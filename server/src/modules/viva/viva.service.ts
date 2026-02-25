import OpenAI from 'openai';
import { supabase } from '../../lib/supabase';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * Generate targeted viva questions based on submission content
 */
export async function generateVivaQuestions(
    submissionId: string,
    content: string,
    assignmentId: string
): Promise<void> {
    // Fetch assignment context and possible instructor-defined questions, including course questions
    const { data: assignment } = await supabase
        .from('assignments')
        .select('title, description, type, viva_questions, courses(viva_questions)')
        .eq('id', assignmentId)
        .single();

    // 1. If instructor provided custom AI Chat (viva) questions on the ASSIGNMENT, use them directly!
    if (assignment && assignment.viva_questions && Array.isArray(assignment.viva_questions) && assignment.viva_questions.length > 0) {
        await supabase.from('viva_sessions').insert({
            submission_id: submissionId,
            questions: assignment.viva_questions,
            follow_up_problem: null, // Custom questions don't have an AI follow-up problem right now
            triggered_by_risk_score: null,
            completed: false,
        });
        return; // Skip OpenAI generation completely
    }

    // 2. Fallback to COURSE level AI Chat (viva) questions
    const course = assignment?.courses as unknown as { viva_questions: any } | null;
    if (course && course.viva_questions && Array.isArray(course.viva_questions) && course.viva_questions.length > 0) {
        await supabase.from('viva_sessions').insert({
            submission_id: submissionId,
            questions: course.viva_questions,
            follow_up_problem: null,
            triggered_by_risk_score: null,
            completed: false,
        });
        return; // Skip OpenAI generation completely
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

    const response = await openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.7,
    });

    const result = JSON.parse(response.choices[0].message.content || '{}');

    await supabase.from('viva_sessions').insert({
        submission_id: submissionId,
        questions: result.questions || [],
        follow_up_problem: result.follow_up_problem || null,
        triggered_by_risk_score: null,
        completed: false,
    });
}

/**
 * Evaluate submitted viva answers
 */
export async function evaluateVivaAnswers(
    vivaSessionId: string,
    answers: Array<{ questionId: string; answer: string }>
): Promise<number> {
    const { data: session } = await supabase
        .from('viva_sessions')
        .select('questions, submission_id')
        .eq('id', vivaSessionId)
        .single();

    if (!session) throw new Error('Viva session not found');

    const questions = session.questions as Array<{ id: string; question: string }>;

    const qa = questions.map(q => {
        const answer = answers.find(a => a.questionId === q.id);
        return `Q: ${q.question}\nA: ${answer?.answer || '(no answer)'}`;
    }).join('\n\n');

    const evalResponse = await openai.chat.completions.create({
        model: 'gpt-4-turbo-preview',
        messages: [
            {
                role: 'system',
                content: 'You are an academic evaluator. Score these viva answers for depth and authenticity of understanding. Return JSON only.',
            },
            {
                role: 'user',
                content: `Evaluate these question-answer pairs for a student's viva exam:\n\n${qa}\n\nReturn JSON: {"score": <0-100>, "notes": "brief evaluation", "authenticity": "genuine|partial|suspicious"}`,
            },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.3,
    });

    const evalResult = JSON.parse(evalResponse.choices[0].message.content || '{}');
    const score = (evalResult.score || 0) / 100;

    await supabase
        .from('viva_sessions')
        .update({
            answers,
            evaluation_score: score,
            evaluation_notes: evalResult.notes,
            completed: true,
            completed_at: new Date().toISOString(),
        })
        .eq('id', vivaSessionId);

    return score;
}
