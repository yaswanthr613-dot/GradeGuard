import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { runSql, sqlStr, sqlVal } from '../../lib/mgmtDb';
import { calculateRiskScore } from '../../utils/scoring';
import { generateVivaQuestions } from '../viva/viva.service';
import { autoGradeSubmission } from '../grading/grading.service';


export async function createSubmission(req: AuthRequest, res: Response) {
    try {
        const {
            assignment_id, content, mcq_answers,
            time_spent_seconds, edit_count, paste_count, tab_switch_count,
            behavior_data
        } = req.body;

        const student_id = req.user!.id;

        // Ensure student profile exists in Supabase (FK guard)
        try {
            const u = req.user!;
            await runSql(
                `INSERT INTO auth.users (id, email, email_confirmed_at, role, instance_id, aud, created_at, updated_at)
                 VALUES (${sqlStr(u.id)}, ${sqlStr(u.email)}, now(), 'authenticated',
                         '00000000-0000-0000-0000-000000000000', 'authenticated', now(), now())
                 ON CONFLICT (id) DO NOTHING`
            );
            await runSql(
                `INSERT INTO public.profiles (id, full_name, role)
                 VALUES (${sqlStr(u.id)}, ${sqlStr(u.full_name || u.email)}, ${sqlStr(u.role)})
                 ON CONFLICT (id) DO NOTHING`
            );
        } catch (syncErr) {
            console.warn('[createSubmission] profile sync warning:', (syncErr as Error).message);
        }

        // Fetch assignment for context
        const assignments = await runSql(
            `SELECT id, risk_threshold FROM public.assignments WHERE id = ${sqlStr(assignment_id)}`
        );
        if (!assignments || assignments.length === 0) {
            return res.status(404).json({ error: 'Assignment not found' });
        }
        const assignment = assignments[0];

        // Create the submission
        const mcqJson = mcq_answers ? JSON.stringify(mcq_answers).replace(/'/g, "''") : 'null';
        const rows = await runSql(
            `INSERT INTO public.submissions
               (assignment_id, student_id, content, mcq_answers, time_spent_seconds, edit_count, paste_count, tab_switch_count, status)
             VALUES (
               ${sqlStr(assignment_id)},
               ${sqlStr(student_id)},
               ${sqlStr(content ?? '')},
               ${mcq_answers ? `'${mcqJson}'::jsonb` : 'NULL'},
               ${time_spent_seconds || 0},
               ${edit_count || 0},
               ${paste_count || 0},
               ${tab_switch_count || 0},
               'pending'
             )
             RETURNING *`
        );
        const submission = rows[0];

        // Save behavior session (best-effort)
        if (behavior_data) {
            const bd = behavior_data;
            await runSql(
                `INSERT INTO public.behavior_sessions
                   (submission_id, avg_typing_speed, peak_typing_speed, idle_time_seconds,
                    keystroke_count, copy_paste_events, backspace_count, focus_lost_count)
                 VALUES (
                   ${sqlStr(submission.id)},
                   ${bd.avgTypingSpeed || 0}, ${bd.peakTypingSpeed || 0}, ${bd.idleTimeSeconds || 0},
                   ${bd.keystrokeCount || 0}, ${bd.copyPasteEvents || 0}, ${bd.backspaceCount || 0},
                   ${bd.focusLostCount || 0}
                 )
                 ON CONFLICT DO NOTHING`
            ).catch(() => { }); // non-critical
        }

        // MCQ auto-grading
        let grade: number | null = null;
        let breakdown: Record<string, { correct: boolean; correct_option_id: string }> = {};

        if (mcq_answers) {
            const questions = await runSql(
                `SELECT id, correct_option_id, points FROM public.mcq_questions WHERE assignment_id = ${sqlStr(assignment_id)}`
            );
            let earned = 0, total = 0;
            for (const q of (questions ?? [])) {
                total += q.points;
                const isCorrect = mcq_answers[q.id] === q.correct_option_id;
                if (isCorrect) earned += q.points;
                breakdown[q.id] = { correct: isCorrect, correct_option_id: q.correct_option_id };
            }
            grade = total > 0 ? Math.round((earned / total) * 100) : 0;

            await runSql(
                `UPDATE public.submissions SET grade = ${grade}, status = 'graded', graded_at = now()
                 WHERE id = ${sqlStr(submission.id)}`
            );
        }

        // Compute risk + viva asynchronously (don't block the response)
        computeAndStoreRisk(submission.id, student_id, assignment_id, {
            content,
            behavior_data,
            time_spent_seconds,
            paste_count,
            tab_switch_count,
            edit_count,
            risk_threshold: assignment.risk_threshold,
            is_mcq: !!mcq_answers,
        }).catch(console.error);


        return res.status(201).json({ ...submission, grade, breakdown });
    } catch (err) {
        console.error('[createSubmission]', err);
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

    await runSql(
        `UPDATE public.submissions SET
           risk_score = ${riskScore},
           integrity_flag = ${riskScore > (data.risk_threshold as number || 0.65)},
           status = ${sqlStr(riskScore > (data.risk_threshold as number || 0.65) ? 'viva_required' : 'pending')}
         WHERE id = ${sqlStr(submissionId)}`
    );

    // Auto-grade essay/programming submissions with AI
    if (!data.is_mcq) {
        await autoGradeSubmission(submissionId).catch(err =>
            console.warn('[autoGrade] Failed:', err.message)
        );
    }

    // Always generate AI Chat (viva) questions
    await generateVivaQuestions(submissionId, data.content as string, assignmentId).catch(console.error);

    if (riskScore > (data.risk_threshold as number || 0.65)) {
        await runSql(
            `INSERT INTO public.notifications (user_id, type, title, message, metadata)
             VALUES (
               ${sqlStr(studentId)},
               'viva_triggered',
               '⚠️ Integrity Verification Required',
               'Your submission requires a verification interview.',
               '${JSON.stringify({ submissionId, riskScore }).replace(/'/g, "''")}'::jsonb
             )
             ON CONFLICT DO NOTHING`
        ).catch(() => { });
    }
}


export async function getSubmission(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const rows = await runSql(
            `SELECT s.*,
                    COALESCE((SELECT row_to_json(bs) FROM public.behavior_sessions bs WHERE bs.submission_id = s.id LIMIT 1), NULL) as behavior_sessions,
                    COALESCE((SELECT row_to_json(sr) FROM public.similarity_reports sr WHERE sr.submission_id = s.id LIMIT 1), NULL) as similarity_reports,
                    COALESCE((SELECT row_to_json(vs) FROM public.viva_sessions vs WHERE vs.submission_id = s.id LIMIT 1), NULL) as viva_sessions
             FROM public.submissions s WHERE s.id = ${sqlStr(id)}`
        );
        if (!rows || rows.length === 0) return res.status(404).json({ error: 'Not found' });
        const data = rows[0];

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
        const rows = await runSql(
            `SELECT s.*, p.full_name, p.email as student_email,
                    sr.structural_similarity_max, sr.semantic_similarity_max, sr.fingerprint_deviation
             FROM public.submissions s
             LEFT JOIN public.profiles p ON p.id = s.student_id
             LEFT JOIN public.similarity_reports sr ON sr.submission_id = s.id
             WHERE s.assignment_id = ${sqlStr(id)}
             ORDER BY s.risk_score DESC NULLS LAST`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function getMySubmissions(req: AuthRequest, res: Response) {
    try {
        const rows = await runSql(
            `SELECT s.*, json_build_object('id', a.id, 'title', a.title, 'type', a.type, 'max_score', a.max_score) as assignments
             FROM public.submissions s
             JOIN public.assignments a ON a.id = s.assignment_id
             WHERE s.student_id = ${sqlStr(req.user!.id)}
             ORDER BY s.submission_time DESC NULLS LAST`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function saveVersion(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { content } = req.body;

        const versions = await runSql(
            `SELECT COALESCE(MAX(version_number), 0) as max_ver FROM public.submission_versions WHERE submission_id = ${sqlStr(id)}`
        );
        const nextVersion = (versions[0]?.max_ver ?? 0) + 1;

        const rows = await runSql(
            `INSERT INTO public.submission_versions (submission_id, content_snapshot, version_number)
             VALUES (${sqlStr(id)}, ${sqlStr(content)}, ${nextVersion})
             RETURNING *`
        );
        return res.status(201).json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}
