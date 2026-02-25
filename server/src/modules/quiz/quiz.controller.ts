import { Request, Response } from 'express';
import OpenAI from 'openai';
import { supabase } from '../../lib/supabase';

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/**
 * GET /api/quiz/:id
 * Public endpoint — no auth required.
 * Returns assignment details + questions (without correct_option_id).
 */
export async function getPublicQuiz(req: Request, res: Response) {
    try {
        const { id } = req.params;

        const { data: assignment, error: aErr } = await supabase
            .from('assignments')
            .select('id, title, description, type, deadline, max_score, is_published, courses(title)')
            .eq('id', id)
            .single();

        if (aErr || !assignment) return res.status(404).json({ error: 'Quiz not found' });
        if (!assignment.is_published) return res.status(403).json({ error: 'This quiz is not published yet' });
        if (assignment.type !== 'mcq') return res.status(400).json({ error: 'This assignment is not an MCQ quiz' });

        const { data: questions, error: qErr } = await supabase
            .from('mcq_questions')
            .select('id, question_text, options, points, order_index')
            .eq('assignment_id', id)
            .order('order_index', { ascending: true });

        if (qErr) throw qErr;

        return res.json({ ...assignment, questions: questions ?? [] });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

/**
 * POST /api/quiz/:id/submit
 * Public endpoint — no auth required.
 * Body: { answers: { [questionId]: optionId }, name?: string }
 * Returns: { score, total, grade, correct, total_questions }
 */
export async function submitPublicQuiz(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const { answers = {}, name = 'Anonymous' } = req.body;

        // Validate assignment
        const { data: assignment, error: aErr } = await supabase
            .from('assignments')
            .select('id, type, max_score, is_published')
            .eq('id', id)
            .single();

        if (aErr || !assignment) return res.status(404).json({ error: 'Quiz not found' });
        if (!assignment.is_published) return res.status(403).json({ error: 'Quiz not published' });
        if (assignment.type !== 'mcq') return res.status(400).json({ error: 'Not an MCQ quiz' });

        // Fetch correct answers
        const { data: questions, error: qErr } = await supabase
            .from('mcq_questions')
            .select('id, correct_option_id, points')
            .eq('assignment_id', id);

        if (qErr) throw qErr;

        // Grade the submission
        let earnedPoints = 0;
        let totalPoints = 0;
        let correctCount = 0;
        const breakdown: Record<string, { correct: boolean; correct_option_id: string }> = {};

        for (const q of (questions ?? [])) {
            totalPoints += q.points;
            const isCorrect = answers[q.id] === q.correct_option_id;
            if (isCorrect) {
                earnedPoints += q.points;
                correctCount++;
            }
            breakdown[q.id] = { correct: isCorrect, correct_option_id: q.correct_option_id };
        }

        const totalQuestions = (questions ?? []).length;
        const grade = totalPoints > 0 ? Math.round((earnedPoints / totalPoints) * 100) : 0;

        // Save as an anonymous submission (student_id = null for public quiz submits)
        await supabase.from('submissions').insert({
            assignment_id: id,
            student_id: null,
            content: name,          // store name as content for identification
            mcq_answers: answers,
            grade,
            status: 'graded',
            time_spent_seconds: 0,
        });

        return res.json({
            correct: correctCount,
            total_questions: totalQuestions,
            earned_points: earnedPoints,
            total_points: totalPoints,
            grade,
            breakdown,
        });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

/**
 * POST /api/quiz/:id/doubt
 * Public endpoint.
 * Body: { question: string, answers?: { [questionId]: optionId } }
 */
export async function askQuizDoubt(req: Request, res: Response) {
    try {
        const { id } = req.params;
        const question = String(req.body?.question || '').trim();
        const answers = (req.body?.answers || {}) as Record<string, string>;

        if (!question) return res.status(400).json({ error: 'Question is required.' });
        if (!process.env.OPENAI_API_KEY || process.env.OPENAI_API_KEY.includes('placeholder')) {
            return res.status(503).json({ error: 'AI doubt assistant is not configured.' });
        }

        const { data: assignment, error: aErr } = await supabase
            .from('assignments')
            .select('id, title, description, type, is_published')
            .eq('id', id)
            .single();

        if (aErr || !assignment) return res.status(404).json({ error: 'Quiz not found' });
        if (!assignment.is_published) return res.status(403).json({ error: 'Quiz not published' });
        if (assignment.type !== 'mcq') return res.status(400).json({ error: 'Not an MCQ quiz' });

        const { data: questions, error: qErr } = await supabase
            .from('mcq_questions')
            .select('id, question_text, options, correct_option_id, points, order_index')
            .eq('assignment_id', id)
            .order('order_index', { ascending: true });

        if (qErr) throw qErr;

        const normalized = (questions ?? []).map((q: any) => {
            const selectedOptionId = answers[q.id] ?? null;
            const selectedOption = Array.isArray(q.options)
                ? q.options.find((opt: any) => opt.id === selectedOptionId)
                : null;
            const correctOption = Array.isArray(q.options)
                ? q.options.find((opt: any) => opt.id === q.correct_option_id)
                : null;

            return {
                question: q.question_text,
                points: q.points,
                selected: selectedOption?.text ?? null,
                correct: correctOption?.text ?? null,
                isCorrect: selectedOptionId === q.correct_option_id,
            };
        });

        const weakAreas = normalized
            .filter(q => !q.isCorrect)
            .slice(0, 8)
            .map(q => ({
                question: q.question,
                selected: q.selected,
                correct: q.correct,
            }));

        const response = await openai.chat.completions.create({
            model: 'gpt-4o-mini',
            temperature: 0.4,
            messages: [
                {
                    role: 'system',
                    content: 'You are a patient academic tutor helping a student after they submitted a quiz. Keep responses concise and clear.',
                },
                {
                    role: 'user',
                    content: `Quiz title: ${assignment.title}
Quiz description: ${assignment.description || '(none)'}

Student weak areas (wrong answers):
${JSON.stringify(weakAreas, null, 2)}

Student doubt:
${question}

Answer the doubt directly and teach the underlying concept briefly with one simple example when helpful.`,
                },
            ],
        });

        const reply = response.choices[0]?.message?.content?.trim() || 'I could not generate a response right now.';
        return res.json({ reply });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}
