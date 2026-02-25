import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { runSql, sqlStr, sqlVal } from '../../lib/mgmtDb';

// ── GET /api/courses ──────────────────────────────────────────────────────────
export async function listCourses(req: AuthRequest, res: Response) {
    try {
        const user = req.user!;

        if (user.role === 'instructor' || user.role === 'admin') {
            let rows = await runSql(
                `SELECT id, title, description, created_at, viva_questions
                 FROM public.courses
                 WHERE instructor_id = ${sqlStr(user.id)}
                 ORDER BY created_at ASC`
            );

            // First login: auto-seed default courses
            if (!rows || rows.length === 0) {
                try {
                    // Ensure profile exists first
                    await runSql(
                        `INSERT INTO public.profiles (id, full_name, role)
                         VALUES (${sqlStr(user.id)}, ${sqlStr(user.full_name || user.email)}, ${sqlStr(user.role)})
                         ON CONFLICT (id) DO NOTHING`
                    );
                    await seedDefaultCourses(user.id);
                    rows = await runSql(
                        `SELECT id, title, description, created_at, viva_questions
                         FROM public.courses
                         WHERE instructor_id = ${sqlStr(user.id)}
                         ORDER BY created_at ASC`
                    );
                } catch (seedErr) {
                    console.error('[COURSES] Seed failed:', (seedErr as Error).message);
                    rows = [];
                }
            }

            return res.json(rows);
        }

        // Students – courses they are enrolled in
        const rows = await runSql(
            `SELECT c.id, c.title, c.description
             FROM public.enrollments e
             JOIN public.courses c ON c.id = e.course_id
             WHERE e.student_id = ${sqlStr(user.id)}`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// Default course templates
const DEFAULT_COURSES = [
    { title: 'Data Structures & Algorithms', description: 'Core CS fundamentals: arrays, trees, graphs, sorting, and complexity analysis.' },
    { title: 'Web Development', description: 'Full-stack development with HTML, CSS, JavaScript, React, and REST APIs.' },
    { title: 'Machine Learning', description: 'Supervised and unsupervised learning, neural networks, and model evaluation.' },
    { title: 'Database Systems', description: 'Relational and NoSQL databases, SQL, indexing, transactions, and query optimisation.' },
    { title: 'Linear Algebra', description: 'Vectors, matrices, eigenvalues, linear transformations, and their applications.' },
    { title: 'Calculus & Analysis', description: 'Limits, derivatives, integrals, series, and multivariable calculus.' },
    { title: 'Probability & Statistics', description: 'Distributions, hypothesis testing, regression, and Bayesian inference.' },
    { title: 'Physics: Mechanics & Waves', description: 'Newtonian mechanics, oscillations, wave phenomena, and thermodynamics.' },
    { title: 'Introduction to Chemistry', description: 'Atomic structure, chemical bonding, reactions, and stoichiometry.' },
    { title: 'Digital Circuit Design', description: 'Logic gates, combinational and sequential circuits, FPGA prototyping.' },
    { title: 'Technical Writing & Communication', description: 'Academic writing, research proposals, reports, and presentation skills.' },
    { title: 'Research Methods', description: 'Quantitative and qualitative research design, literature review, and ethics.' },
];

async function seedDefaultCourses(instructorId: string): Promise<void> {
    for (const c of DEFAULT_COURSES) {
        await runSql(
            `INSERT INTO public.courses (instructor_id, title, description, viva_questions)
             VALUES (${sqlStr(instructorId)}, ${sqlStr(c.title)}, ${sqlStr(c.description)}, '[]'::jsonb)
             ON CONFLICT DO NOTHING`
        );
    }
}

// ── GET /api/courses/:id ──────────────────────────────────────────────────────
export async function getCourse(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const rows = await runSql(
            `SELECT c.*, 
                    json_agg(json_build_object('id', a.id, 'title', a.title, 'type', a.type, 'is_published', a.is_published, 'deadline', a.deadline)) FILTER (WHERE a.id IS NOT NULL) as assignments
             FROM public.courses c
             LEFT JOIN public.assignments a ON a.course_id = c.id
             WHERE c.id = ${sqlStr(id)}
             GROUP BY c.id`
        );
        if (!rows || rows.length === 0) return res.status(404).json({ error: 'Course not found' });
        return res.json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// ── POST /api/courses ─────────────────────────────────────────────────────────
export async function createCourse(req: AuthRequest, res: Response) {
    try {
        const { title, description, viva_questions } = req.body;
        if (!title) return res.status(400).json({ error: 'title is required' });

        const user = req.user!;

        // Ensure auth.users → profiles chain exists (FK guard after DB wipe)
        try {
            // 1. Insert into auth.users (which profiles.id FK references)
            await runSql(
                `INSERT INTO auth.users (id, email, email_confirmed_at, role, instance_id, aud, created_at, updated_at)
                 VALUES (
                   ${sqlStr(user.id)},
                   ${sqlStr(user.email)},
                   now(),
                   'authenticated',
                   '00000000-0000-0000-0000-000000000000',
                   'authenticated',
                   now(),
                   now()
                 )
                 ON CONFLICT (id) DO NOTHING`
            );
            // 2. Now insert into profiles
            await runSql(
                `INSERT INTO public.profiles (id, full_name, role)
                 VALUES (${sqlStr(user.id)}, ${sqlStr(user.full_name || user.email)}, ${sqlStr(user.role)})
                 ON CONFLICT (id) DO NOTHING`
            );
        } catch (syncErr) {
            console.warn('[createCourse] Profile sync warning:', (syncErr as Error).message);
        }

        const vivaJson = viva_questions ? JSON.stringify(viva_questions) : '[]';

        const rows = await runSql(
            `INSERT INTO public.courses (title, description, instructor_id, viva_questions)
             VALUES (${sqlStr(title)}, ${sqlStr(description ?? null)}, ${sqlStr(user.id)}, '${vivaJson.replace(/'/g, "''")}'::jsonb)
             RETURNING *`
        );

        return res.status(201).json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}


// ── PATCH /api/courses/:id ────────────────────────────────────────────────────
export async function updateCourse(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { title, description, viva_questions } = req.body;

        // Verify ownership
        const existing = await runSql(
            `SELECT instructor_id FROM public.courses WHERE id = ${sqlStr(id)}`
        );

        if (!existing.length || existing[0].instructor_id !== req.user!.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const setParts = [];
        if (title !== undefined) setParts.push(`title = ${sqlStr(title)}`);
        if (description !== undefined) setParts.push(`description = ${sqlStr(description)}`);
        if (viva_questions !== undefined) {
            const vivaJson = JSON.stringify(viva_questions).replace(/'/g, "''");
            setParts.push(`viva_questions = '${vivaJson}'::jsonb`);
        }

        if (setParts.length === 0) {
            return res.json(existing[0]);
        }

        const rows = await runSql(
            `UPDATE public.courses SET ${setParts.join(', ')} WHERE id = ${sqlStr(id)} RETURNING *`
        );

        return res.json(rows[0]);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// ── DELETE /api/courses/:id ───────────────────────────────────────────────────
export async function deleteCourse(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;

        const existing = await runSql(
            `SELECT instructor_id FROM public.courses WHERE id = ${sqlStr(id)}`
        );

        if (!existing.length || existing[0].instructor_id !== req.user!.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await runSql(`DELETE FROM public.courses WHERE id = ${sqlStr(id)}`);
        return res.json({ message: 'Course deleted' });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// ── GET /api/courses/:id/enrollments ─────────────────────────────────────────
export async function getCourseEnrollments(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const rows = await runSql(
            `SELECT e.id, e.student_id, e.enrolled_at, p.full_name, p.email
             FROM public.enrollments e
             JOIN public.profiles p ON p.id = e.student_id
             WHERE e.course_id = ${sqlStr(id)}`
        );
        return res.json(rows ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}

// ── POST /api/courses/:id/enroll ──────────────────────────────────────────────
export async function enrollStudent(req: AuthRequest, res: Response) {
    try {
        const { id } = req.params;
        const { student_id } = req.body;
        const targetStudent = student_id ?? req.user!.id;

        const rows = await runSql(
            `INSERT INTO public.enrollments (course_id, student_id)
             VALUES (${sqlStr(id)}, ${sqlStr(targetStudent)})
             ON CONFLICT (course_id, student_id) DO NOTHING
             RETURNING *`
        );

        return res.status(201).json(rows[0] ?? { course_id: id, student_id: targetStudent });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
}
