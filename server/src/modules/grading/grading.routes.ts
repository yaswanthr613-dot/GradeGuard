import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';
import { autoGradeSubmission, getAssignmentGrades } from './grading.service';

export const gradingRouter = Router();
gradingRouter.use(authenticate);

// ── IMPORTANT: static routes MUST come before parameterised ones ──────────────

// GET /api/grading/pending  - Get all pending submissions (requires grading)
gradingRouter.get('/pending', requireInstructor, async (req: AuthRequest, res: Response) => {
    try {
        const { data: courses } = await supabase
            .from('courses')
            .select('id')
            .eq('instructor_id', req.user!.id);

        const courseIds = (courses ?? []).map((c: any) => c.id);

        const { data: assignments } = await supabase
            .from('assignments')
            .select('id')
            .in('course_id', courseIds);

        const ids = (assignments ?? []).map((a: any) => a.id);

        const { data, error } = await supabase
            .from('submissions')
            .select(`
                *,
                profiles!student_id(full_name),
                assignments(title, type, max_score)
            `)
            .in('assignment_id', ids)
            .in('status', ['pending', 'viva_complete'])
            .order('submission_time', { ascending: true });

        if (error) throw error;
        return res.json(data ?? []);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});

// GET /api/grading/assignment/:assignmentId  - Get all grades for an assignment
gradingRouter.get('/assignment/:assignmentId', requireInstructor, async (req: AuthRequest, res: Response) => {
    try {
        const grades = await getAssignmentGrades(req.params.assignmentId);
        return res.json(grades);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});

// POST /api/grading/:submissionId/auto-grade  - AI auto-grade (instructor)
gradingRouter.post('/:submissionId/auto-grade', requireInstructor, async (req: AuthRequest, res: Response) => {
    try {
        const result = await autoGradeSubmission(req.params.submissionId);
        return res.json({
            message: 'Auto-grade complete. Please review and confirm.',
            ...result,
        });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});

// POST /api/grading/:submissionId  - Manual grade (instructor)
gradingRouter.post('/:submissionId', requireInstructor, async (req: AuthRequest, res: Response) => {
    try {
        const { submissionId } = req.params;
        const { grade, feedback, grade_breakdown } = req.body;

        const { data, error } = await supabase
            .from('submissions')
            .update({
                grade,
                feedback,
                grade_breakdown,
                status: 'graded',
                graded_at: new Date().toISOString(),
                graded_by: req.user!.id,
            })
            .eq('id', submissionId)
            .select()
            .single();

        if (error) throw error;

        // Notify student
        await supabase.from('notifications').insert({
            user_id: data.student_id,
            type: 'graded',
            title: '📝 Your submission has been graded',
            message: `You received ${grade} points. Check your feedback.`,
            metadata: { submissionId, grade },
        }).maybeSingle();

        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});
