import { openrouter, CHAT_MODEL, GRADE_MODEL } from '../../lib/openrouter';
import { runSql, sqlStr, sqlVal } from '../../lib/mgmtDb';

/**
 * Generate targeted viva questions based on submission content
 */
export async function generateVivaQuestions(
    submissionId: string,
    content: string,
    assignmentId: string
): Promise<void> {
    // Fetch assignment + course viva questions via SQL
    const rows = await runSql(
        `SELECT a.title, a.description, a.type, a.viva_questions,
                c.viva_questions as course_viva_questions
         FROM public.assignments a
         JOIN public.courses c ON c.id = a.course_id
         WHERE a.id = ${sqlStr(assignmentId)}`
    );
    const assignment = rows[0] ?? null;

    // 1. Use instructor-defined assignment-level questions
    if (assignment?.viva_questions && Array.isArray(assignment.viva_questions) && assignment.viva_questions.length > 0) {
        await runSql(
            `INSERT INTO public.viva_sessions (submission_id, questions, follow_up_problem, triggered_by_risk_score, completed)
             VALUES (${sqlStr(submissionId)}, '${JSON.stringify(assignment.viva_questions).replace(/'/g, "''")}', NULL, NULL, false)`
        );
        return;
    }

    // 2. Fallback to course-level questions
    if (assignment?.course_viva_questions && Array.isArray(assignment.course_viva_questions) && assignment.course_viva_questions.length > 0) {
        await runSql(
            `INSERT INTO public.viva_sessions (submission_id, questions, follow_up_problem, triggered_by_risk_score, completed)
             VALUES (${sqlStr(submissionId)}, '${JSON.stringify(assignment.course_viva_questions).replace(/'/g, "''")}', NULL, NULL, false)`
        );
        return;
    }

    // 3. Otherwise, fallback to generating them with OpenAI
    const assignmentContext = assignment
        ? `Assignment: "${assignment.title}"\nType: ${assignment.type}\n${assignment.description || ''}`
        : 'Assignment';

    const systemPrompt = `You are an academic integrity verifier. Based on the student's submission, generate 3 targeted questions 
that will reveal whether they truly understand their work. Questions should probe deep conceptual understanding, 
not surface-level recall. Return valid JSON only.`;

    const userPrompt = `${assignmentContext}

Student Submission:
"""
${content.slice(0, 4000)}
"""

Generate 3 deep verification questions that:
1. Target specific choices made in the submission
2. Require genuine understanding to answer
3. Cannot be answered without understanding the work

Return as JSON with this exact structure:
{
  "questions": [
    {"id": "q1", "question": "...", "context": "Why this question targets authenticity"},
    {"id": "q2", "question": "...", "context": "..."},
    {"id": "q3", "question": "...", "context": "..."}
  ],
  "follow_up_problem": {
    "prompt": "A related but different problem testing the same concepts",
    "sample_solution": "Brief outline of what a correct answer looks like"
  }
}`;

    const response = await openrouter.chat.completions.create({
        model: CHAT_MODEL,
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        temperature: 0.7,
    });

    let result: any = {};
    try { result = JSON.parse(response.choices[0].message.content || '{}'); } catch { }

    await runSql(
        `INSERT INTO public.viva_sessions (submission_id, questions, follow_up_problem, triggered_by_risk_score, completed)
         VALUES (
           ${sqlStr(submissionId)},
           '${JSON.stringify(result.questions || []).replace(/'/g, "''")}',
           ${result.follow_up_problem ? `'${JSON.stringify(result.follow_up_problem).replace(/'/g, "''")}'::jsonb` : 'NULL'},
           NULL,
           false
         )`
    );
}

/**
 * Evaluate submitted viva answers
 */
export async function evaluateVivaAnswers(
    vivaSessionId: string,
    answers: Array<{ questionId: string; answer: string }>
): Promise<number> {
    const rows = await runSql(
        `SELECT questions, submission_id FROM public.viva_sessions WHERE id = ${sqlStr(vivaSessionId)}`
    );
    if (!rows || rows.length === 0) throw new Error('Viva session not found');
    const session = rows[0];

    const questions = session.questions as Array<{ id: string; question: string }>;

    const qa = questions.map(q => {
        const answer = answers.find(a => a.questionId === q.id);
        return `Q: ${q.question}\nA: ${answer?.answer || '(no answer)'}`;
    }).join('\n\n');

    const evalResponse = await openrouter.chat.completions.create({
        model: GRADE_MODEL,
        messages: [
            {
                role: 'system',
                content: 'You are an academic evaluator. Score these viva answers for depth and authenticity of understanding. Return JSON only: {"score": <0-100>, "notes": "brief evaluation", "authenticity": "genuine|partial|suspicious"}',
            },
            {
                role: 'user',
                content: `Evaluate these question-answer pairs for a student's viva exam:\n\n${qa}`,
            },
        ],
        temperature: 0.3,
    });

    let evalResult: any = {};
    try { evalResult = JSON.parse(evalResponse.choices[0].message.content || '{}'); } catch { }
    const score = (evalResult.score || 0) / 100;

    await runSql(
        `UPDATE public.viva_sessions SET
           answers = '${JSON.stringify(answers).replace(/'/g, "''")}',
           evaluation_score = ${score},
           evaluation_notes = ${sqlStr(evalResult.notes || '')},
           completed = true,
           completed_at = now()
         WHERE id = ${sqlStr(vivaSessionId)}`
    );

    return score;
}
