import { Response } from 'express';
import { supabase } from '../../lib/supabase';
import { AuthRequest } from '../../middleware/auth';
import { calculateRiskScore } from '../../utils/scoring';
import { generateVivaQuestions } from '../viva/viva.service';

export async function createSubmission(req: AuthRequest, res: Response) {
    try {
        const {
            assignment_id, content, mcq_answers,
            time_spent_seconds, edit_count, paste_count, tab_switch_count,
            behavior_data
        } = req.body;

        const student_id = req.user!.id;

        // Fetch assignment for context
        const { data: assignment } = await supabase
            .from('assignments')
            .select('id, risk_threshold')
            .eq('id', assignment_id)
            .single();

        if (!assignment) return res.status(404).json({ error: 'Assignment not found' });

        // Create the submission
        const { data: submission, error } = await supabase
            .from('submissions')
            .insert({
                assignment_id,
                student_id,
                content,
                mcq_answers,
                time_spent_seconds,
                edit_count,
                paste_count,
                tab_switch_count,
                status: 'pending',
            })
            .select()
            .single();

        if (error || !submission) throw error;

        // Save behavior session
        if (behavior_data) {
            await supabase.from('behavior_sessions').insert({
                submission_id: submission.id,
                avg_typing_speed: behavior_data.avgTypingSpeed,
                peak_typing_speed: behavior_data.peakTypingSpeed,
                idle_time_seconds: behavior_data.idleTimeSeconds,
                keystroke_count: behavior_data.keystrokeCount,
                copy_paste_events: behavior_data.copyPasteEvents,
                backspace_count: behavior_data.backspaceCount,
                focus_lost_count: behavior_data.focusLostCount,
                burst_typing_intervals: behavior_data.burstTypingIntervals,
                raw_events: behavior_data.rawEvents,
            });
        }

        // ── MCQ auto-grading ────────────────────────────────────────────
        let grade: number | null = null;
        let breakdown: Record<string, { correct: boolean; correct_option_id: string }> = {};

        if (mcq_answers) {
            const { data: questions } = await supabase
                .from('mcq_questions')
                .select('id, correct_option_id, points')
                .eq('assignment_id', assignment_id);

            let earned = 0;
            let total = 0;
            for (const q of (questions ?? [])) {
                total += q.points;
                const isCorrect = mcq_answers[q.id] === q.correct_option_id;
                if (isCorrect) earned += q.points;
                breakdown[q.id] = { correct: isCorrect, correct_option_id: q.correct_option_id };
            }
            grade = total > 0 ? Math.round((earned / total) * 100) : 0;

            // Update submission with grade
            await supabase
                .from('submissions')
                .update({ grade, status: 'graded', graded_at: new Date().toISOString() })
                .eq('id', submission.id);
        }

        // Compute risk score asynchronously
        computeAndStoreRisk(submission.id, student_id, assignment_id, {
            content,
            behavior_data,
            time_spent_seconds,
            paste_count,
            tab_switch_count,
            edit_count,
            risk_threshold: assignment.risk_threshold,
        }).catch(console.error);

        return res.status(201).json({ ...submission, grade, breakdown });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

async function computeAndStoreRisk(
    submissionId: string,
    studentId: string,
    assignmentId: string,
    data: Record<string, unknown>
) {
    const riskScore = await calculateRiskScore(studentId, assignmentId, data);

    const { error } = await supabase
        .from('submissions')
        .update({
            risk_score: riskScore,
            integrity_flag: riskScore > (data.risk_threshold as number || 0.65),
            status: riskScore > (data.risk_threshold as number || 0.65) ? 'viva_required' : 'pending',
        })
        .eq('id', submissionId);

    if (error) throw error;

    // ALWAYS generate viva/AI Chat questions for all submissions
    // We catch errors so the main submission flow doesn't break if OpenAI fails
    await generateVivaQuestions(submissionId, data.content as string, assignmentId).catch(console.error);

    if (riskScore > (data.risk_threshold as number || 0.65)) {
        // Create notification ONLY if high risk (mandatory viva)
        await supabase.from('notifications').insert({
            user_id: studentId,
            type: 'viva_triggered',
            title: '⚠️ Integrity Verification Required',
            message: 'Your submission requires a verification interview. Please complete the viva to receive your grade.',
            metadata: { submissionId, riskScore },
        });
    }
}

export async function getSubmission(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { data, error } = await supabase
            .from('submissions')
            .select(`
        *,
        behavior_sessions(*),
        similarity_reports(*),
        viva_sessions(*)
      `)
            .eq('id', id)
            .single();

        if (error || !data) return res.status(404).json({ error: 'Not found' });

        // Students can only see their own
        if (req.user!.role === 'student' && data.student_id !== req.user!.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function getSubmissionsByAssignment(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { data, error } = await supabase
            .from('submissions')
            .select(`
        *,
        profiles!student_id(id, full_name, institution),
        similarity_reports(structural_similarity_max, semantic_similarity_max, fingerprint_deviation)
      `)
            .eq('assignment_id', id)
            .order('risk_score', { ascending: false });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function getMySubmissions(req: AuthRequest, res: Response) {
    try {
        const { data, error } = await supabase
            .from('submissions')
            .select('*, assignments(id, title, type, max_score)')
            .eq('student_id', req.user!.id)
            .order('submission_time', { ascending: false });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function saveVersion(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { content } = req.body;

        // Get latest version number
        const { data: versions } = await supabase
            .from('submission_versions')
            .select('version_number')
            .eq('submission_id', id)
            .order('version_number', { ascending: false })
            .limit(1);

        const nextVersion = versions && versions.length > 0 ? versions[0].version_number + 1 : 1;

        const { data, error } = await supabase
            .from('submission_versions')
            .insert({ submission_id: id, content_snapshot: content, version_number: nextVersion })
            .select()
            .single();

        if (error) throw error;
        return res.status(201).json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}
