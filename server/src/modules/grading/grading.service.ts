import { openrouter, GRADE_MODEL } from '../../lib/openrouter';
import { runSql, sqlStr } from '../../lib/mgmtDb';

export interface AutoGradeResult {
    grade: number;
    feedback: string;
    grade_breakdown: Record<string, number>;
}

/**
 * Auto-grade a submission using DeepSeek/OpenRouter AI.
 * Uses the instructor's predefined model_answer (expected answer) if present.
 */
export async function autoGradeSubmission(submissionId: string): Promise<AutoGradeResult> {
    const rows = await runSql(
        `SELECT s.id, s.content, s.student_id, s.assignment_id,
                a.title, a.description, a.type, a.programming_language, a.max_score, a.model_answer
         FROM public.submissions s
         JOIN public.assignments a ON a.id = s.assignment_id
         WHERE s.id = ${sqlStr(submissionId)}`
    );
    if (!rows || rows.length === 0) throw new Error('Submission not found');
    const sub = rows[0];

    const maxScore = sub.max_score ?? 100;
    const assignmentType = sub.type ?? 'essay';

    // Build grading prompt — include model answer if instructor provided one
    const modelAnswerSection = sub.model_answer
        ? `\n\n**Instructor's Expected Answer / Model Solution**:\n"""\n${sub.model_answer}\n"""\nUse this to evaluate correctness closely.`
        : '';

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

    const userPrompt = `**Assignment**: ${sub.title}
**Type**: ${assignmentType}${sub.programming_language ? ` (${sub.programming_language})` : ''}
**Instructions**: ${sub.description ?? '(none provided)'}
**Max score**: ${maxScore}${modelAnswerSection}

**Student Submission**:
"""
${(sub.content ?? '').slice(0, 6000) || '(empty submission)'}
"""

Grade this submission fairly and provide specific, actionable feedback.`;

    const response = await openrouter.chat.completions.create({
        model: GRADE_MODEL,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        temperature: 0.3,
    });

    // Extract JSON — model may wrap it in markdown code fences
    const raw_text = response.choices[0].message.content || '{}';
    const jsonMatch = raw_text.match(/\{[\s\S]*\}/);
    let raw: any = {};
    try { raw = JSON.parse(jsonMatch ? jsonMatch[0] : raw_text); } catch { }

    const grade = Math.min(maxScore, Math.max(0, Number(raw.grade) || 0));
    const feedback = raw.feedback ?? 'No feedback generated.';
    const grade_breakdown = raw.grade_breakdown ?? {};

    // Persist the grade
    await runSql(
        `UPDATE public.submissions SET
           grade = ${grade},
           feedback = ${sqlStr('[AI] ' + feedback)},
           grade_breakdown = '${JSON.stringify(grade_breakdown).replace(/'/g, "''")}'::jsonb,
           status = 'graded',
           graded_at = now()
         WHERE id = ${sqlStr(submissionId)}`
    );

    // Notify student (best-effort)
    await runSql(
        `INSERT INTO public.notifications (user_id, type, title, message, metadata)
         VALUES (
           ${sqlStr(sub.student_id)},
           'graded',
           '📝 Your submission has been graded',
           ${sqlStr(`You received ${grade}/${maxScore} points. Check your feedback.`)},
           '${JSON.stringify({ submissionId, grade }).replace(/'/g, "''")}'::jsonb
         ) ON CONFLICT DO NOTHING`
    ).catch(() => { });

    return { grade, feedback, grade_breakdown };
}

export async function getAssignmentGrades(assignmentId: string) {
    const rows = await runSql(
        `SELECT s.id, s.student_id, s.grade, s.feedback, s.grade_breakdown, s.status, s.submission_time, s.graded_at,
                p.full_name, p.email
         FROM public.submissions s
         LEFT JOIN public.profiles p ON p.id = s.student_id
         WHERE s.assignment_id = ${sqlStr(assignmentId)} AND s.grade IS NOT NULL
         ORDER BY s.graded_at DESC NULLS LAST`
    );
    return rows ?? [];
}
