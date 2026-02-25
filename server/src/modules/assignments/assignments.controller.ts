import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { runSql, sqlStr, sqlVal } from '../../lib/mgmtDb';

export async function listAssignments(req: AuthRequest, res: Response) {
    try {
        const user = req.user!;

        if (user.role === 'instructor' || user.role === 'admin') {
            const rows = await runSql(
                `SELECT a.*, c.id as course_id_ref, c.title as course_title
                 FROM public.assignments a
                 JOIN public.courses c ON c.id = a.course_id
                 WHERE c.instructor_id = ${sqlStr(user.id)}
                 ORDER BY a.created_at DESC`
            );
            return res.json(rows ?? []);
        }

        // Students – enrolled courses
        const enrollments = await runSql(
            `SELECT course_id FROM public.enrollments WHERE student_id = ${sqlStr(user.id)}`
        );
        const courseIds = (enrollments || []).map((e: any) => e.course_id);

        if (courseIds.length === 0) {
            const rows = await runSql(
                `SELECT a.*, json_build_object('id', c.id, 'title', c.title) as courses
                 FROM public.assignments a
                 JOIN public.courses c ON c.id = a.course_id
                 WHERE a.is_published = true
                 ORDER BY a.deadline ASC NULLS LAST`
            );
            return res.json(rows ?? []);
        }

        const idList = courseIds.map((id: string) => sqlStr(id)).join(', ');
        const rows = await runSql(
            `SELECT a.*, json_build_object('id', c.id, 'title', c.title) as courses
             FROM public.assignments a
             JOIN public.courses c ON c.id = a.course_id
             WHERE a.course_id IN (${idList}) AND a.is_published = true
             ORDER BY a.deadline ASC NULLS LAST`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function getAssignment(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const rows = await runSql(
            `SELECT a.*, json_build_object('id', c.id, 'title', c.title, 'instructor_id', c.instructor_id) as courses,
                    COALESCE((SELECT json_agg(row_to_json(q)) FROM public.mcq_questions q WHERE q.assignment_id = a.id), '[]') as mcq_questions
             FROM public.assignments a
             JOIN public.courses c ON c.id = a.course_id
             WHERE a.id = ${sqlStr(id)}`
        );
        if (!rows || rows.length === 0) return res.status(404).json({ error: 'Assignment not found' });
        return res.json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function createAssignment(req: AuthRequest, res: Response) {
    try {
        const { course_id, title, description, type, deadline, programming_language, max_score, risk_threshold, viva_questions, model_answer } = req.body;

        // Verify instructor owns the course
        const courses = await runSql(
            `SELECT id, instructor_id FROM public.courses WHERE id = ${sqlStr(course_id)} AND instructor_id = ${sqlStr(req.user!.id)}`
        );
        if (!courses || courses.length === 0) return res.status(403).json({ error: 'You do not own this course' });

        const vivaJson = JSON.stringify(viva_questions || []).replace(/'/g, "''");
        const deadlineVal = deadline ? sqlStr(deadline) : 'NULL';

        const rows = await runSql(
            `INSERT INTO public.assignments (course_id, title, description, type, deadline, programming_language, max_score, risk_threshold, viva_questions, model_answer)
             VALUES (
               ${sqlStr(course_id)},
               ${sqlStr(title)},
               ${sqlStr(description ?? null)},
               ${sqlStr(type)},
               ${deadlineVal},
               ${sqlStr(programming_language ?? null)},
               ${max_score || 100},
               ${risk_threshold || 0.65},
               '${vivaJson}'::jsonb,
               ${sqlStr(model_answer ?? null)}
             )
             RETURNING *`
        );

        return res.status(201).json(rows[0]);
    } catch (err) {
        console.error('Assignment Create Error:', err);
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function updateAssignment(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const updates = req.body;

        const setParts: string[] = [];
        if (updates.title !== undefined) setParts.push(`title = ${sqlStr(updates.title)}`);
        if (updates.description !== undefined) setParts.push(`description = ${sqlStr(updates.description)}`);
        if (updates.type !== undefined) setParts.push(`type = ${sqlStr(updates.type)}`);
        if (updates.deadline !== undefined) setParts.push(`deadline = ${updates.deadline ? sqlStr(updates.deadline) : 'NULL'}`);
        if (updates.programming_language !== undefined) setParts.push(`programming_language = ${sqlStr(updates.programming_language)}`);
        if (updates.max_score !== undefined) setParts.push(`max_score = ${Number(updates.max_score)}`);
        if (updates.risk_threshold !== undefined) setParts.push(`risk_threshold = ${Number(updates.risk_threshold)}`);
        if (updates.viva_questions !== undefined) {
            const vivaJson = JSON.stringify(updates.viva_questions).replace(/'/g, "''");
            setParts.push(`viva_questions = '${vivaJson}'::jsonb`);
        }
        if (updates.is_published !== undefined) setParts.push(`is_published = ${updates.is_published}`);

        if (setParts.length === 0) {
            const current = await runSql(`SELECT * FROM public.assignments WHERE id = ${sqlStr(id)}`);
            return res.json(current[0]);
        }

        const rows = await runSql(
            `UPDATE public.assignments SET ${setParts.join(', ')} WHERE id = ${sqlStr(id)} RETURNING *`
        );
        return res.json(rows[0]);
    } catch (err) {
        console.error('Assignment Update Error:', err);
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function deleteAssignment(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        await runSql(`DELETE FROM public.assignments WHERE id = ${sqlStr(id)}`);
        return res.json({ message: 'Assignment deleted' });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function publishAssignment(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const rows = await runSql(
            `UPDATE public.assignments SET is_published = true WHERE id = ${sqlStr(id)} RETURNING *`
        );
        return res.json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function getAssignmentSubmissions(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;

        const assignments = await runSql(
            `SELECT a.id, a.course_id, c.instructor_id
             FROM public.assignments a
             JOIN public.courses c ON c.id = a.course_id
             WHERE a.id = ${sqlStr(id)}`
        );
        if (!assignments || assignments.length === 0) return res.status(404).json({ error: 'Assignment not found' });

        if (req.user!.role === 'instructor' && assignments[0].instructor_id !== req.user!.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const rows = await runSql(
            `SELECT s.id, s.student_id, s.status, s.grade, s.risk_score, s.integrity_flag,
                    s.submission_time, s.graded_at,
                    p.full_name, p.email,
                    sr.structural_similarity_max, sr.semantic_similarity_max, sr.fingerprint_deviation
             FROM public.submissions s
             JOIN public.profiles p ON p.id = s.student_id
             LEFT JOIN public.similarity_reports sr ON sr.submission_id = s.id
             WHERE s.assignment_id = ${sqlStr(id)}
             ORDER BY s.submission_time DESC`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// ─── MCQ Questions ─────────────────────────────────────────────────────────────

export async function getQuestions(req: AuthRequest | any, res: Response) {
    try {
        const { id } = req.params;
        const isInstructor = req.user?.role === 'instructor' || req.user?.role === 'admin';

        const rows = await runSql(
            `SELECT id, question_text, options, correct_option_id, points, order_index
             FROM public.mcq_questions
             WHERE assignment_id = ${sqlStr(id)}
             ORDER BY order_index ASC`
        );

        const questions = (rows ?? []).map((q: any) => {
            if (isInstructor) return q;
            const { correct_option_id, ...rest } = q;
            return rest;
        });

        return res.json(questions);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function createQuestion(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { question_text, options, correct_option_id, points } = req.body;

        if (!question_text || !options || !correct_option_id) {
            return res.status(400).json({ error: 'question_text, options, and correct_option_id are required' });
        }

        const existing = await runSql(
            `SELECT COALESCE(MAX(order_index), -1) as max_idx FROM public.mcq_questions WHERE assignment_id = ${sqlStr(id)}`
        );
        const nextIndex = (existing[0]?.max_idx ?? -1) + 1;
        const optionsJson = JSON.stringify(options).replace(/'/g, "''");

        const rows = await runSql(
            `INSERT INTO public.mcq_questions (assignment_id, question_text, options, correct_option_id, points, order_index)
             VALUES (${sqlStr(id)}, ${sqlStr(question_text)}, '${optionsJson}'::jsonb, ${sqlStr(correct_option_id)}, ${points ?? 1}, ${nextIndex})
             RETURNING *`
        );

        return res.status(201).json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

export async function deleteQuestion(req: AuthRequest, res: Response) {
    try {
        const { qid } = req.params;
        await runSql(`DELETE FROM public.mcq_questions WHERE id = ${sqlStr(qid)}`);
        return res.json({ message: 'Question deleted' });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}
