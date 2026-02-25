import OpenAI from 'openai';
import { supabase } from '../../lib/supabase';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

export interface AutoGradeResult {
    grade: number;
    feedback: string;
    grade_breakdown: Record<string, number>;
}

/**
 * Use GPT-4o to automatically grade a submission.
 * The instructor can review and override the AI result before finalising.
 */
export async function autoGradeSubmission(submissionId: string): Promise<AutoGradeResult> {
    // Fetch submission with its assignment context
    const { data: submission, error: subErr } = await supabase
        .from('submissions')
        .select(`
            id, content, mcq_answers, student_id, assignment_id,
            assignments (title, description, type, programming_language, max_score)
        `)
        .eq('id', submissionId)
        .single();

    if (subErr || !submission) throw new Error('Submission not found');

    const assignment = (submission as any).assignments as {
        title: string;
        description: string;
        type: string;
        programming_language?: string;
        max_score: number;
    } | null;

    if (!assignment) throw new Error('Associated assignment not found');

    const maxScore = assignment.max_score ?? 100;
    const assignmentType = assignment.type ?? 'essay';

    const systemPrompt = `You are an expert academic grader. Evaluate the student's submission against the assignment requirements.
Return ONLY valid JSON with this exact structure:
{
  "grade": <number between 0 and ${maxScore}>,
  "feedback": "<detailed constructive feedback, 3-5 sentences>",
  "grade_breakdown": {
    "content_quality": <0-${Math.round(maxScore * 0.4)}>,
    "correctness": <0-${Math.round(maxScore * 0.4)}>,
    "clarity": <0-${Math.round(maxScore * 0.2)}>
  }
}`;

    const userPrompt = `**Assignment**: ${assignment.title}
**Type**: ${assignmentType}${assignment.programming_language ? ` (${assignment.programming_language})` : ''}
**Instructions**: ${assignment.description ?? '(none provided)'}
**Max score**: ${maxScore}

**Student Submission**:
"""
${((submission as any).content ?? '').slice(0, 6000) || '(empty submission)'}
"""

Grade this submission fairly and provide specific, actionable feedback.`;

    const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
    });

    const raw = JSON.parse(response.choices[0].message.content || '{}');
    const grade = Math.min(maxScore, Math.max(0, Number(raw.grade) || 0));
    const feedback = raw.feedback ?? 'No feedback generated.';
    const grade_breakdown = raw.grade_breakdown ?? {};

    // Persist the auto-grade (mark with ai_ prefix so instructor knows it's AI)
    await supabase
        .from('submissions')
        .update({
            grade,
            feedback: `[AI Draft] ${feedback}`,
            grade_breakdown,
            status: 'graded',
            graded_at: new Date().toISOString(),
        })
        .eq('id', submissionId);

    // Notify student
    await supabase.from('notifications').insert({
        user_id: (submission as any).student_id,
        type: 'graded',
        title: '📝 Your submission has been graded',
        message: `You received ${grade}/${maxScore} points. Check your feedback.`,
        metadata: { submissionId, grade },
    }).maybeSingle();   // don't throw if notifications table not present

    return { grade, feedback, grade_breakdown };
}

/**
 * Fetch all graded submissions for a given assignment
 */
export async function getAssignmentGrades(assignmentId: string) {
    const { data, error } = await supabase
        .from('submissions')
        .select(`
            id, student_id, grade, feedback, grade_breakdown, status, submission_time, graded_at,
            profiles!student_id(full_name, email)
        `)
        .eq('assignment_id', assignmentId)
        .not('grade', 'is', null)
        .order('graded_at', { ascending: false });

    if (error) throw error;
    return data ?? [];
}
