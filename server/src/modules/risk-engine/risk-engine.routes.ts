import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';

export const riskEngineRouter = Router();
riskEngineRouter.use(authenticate, requireInstructor);

// GET /api/risk/heatmap/:assignmentId  - Risk heatmap data for instructor
riskEngineRouter.get('/heatmap/:assignmentId', async (req: AuthRequest, res: Response) => {
    try {
        const { data, error } = await supabase
            .from('submissions')
            .select(`
        id, risk_score, integrity_flag, status, student_id,
        profiles!student_id(full_name),
        behavior_sessions(avg_typing_speed, copy_paste_events, focus_lost_count),
        similarity_reports(structural_similarity_max, fingerprint_deviation)
      `)
            .eq('assignment_id', req.params.assignmentId)
            .order('risk_score', { ascending: false });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});

// GET /api/risk/dashboard  - Instructor overview across all their assignments
riskEngineRouter.get('/dashboard', async (req: AuthRequest, res: Response) => {
    try {
        // Get instructor's courses
        const { data: courses } = await supabase
            .from('courses')
            .select('id')
            .eq('instructor_id', req.user!.id);

        const courseIds = (courses || []).map(c => c.id);

        const { data: assignments } = await supabase
            .from('assignments')
            .select('id')
            .in('course_id', courseIds);

        const assignmentIds = (assignments || []).map(a => a.id);

        const { data, error } = await supabase
            .from('submissions')
            .select('id, risk_score, integrity_flag, status, assignment_id, created_at')
            .in('assignment_id', assignmentIds)
            .order('risk_score', { ascending: false })
            .limit(200);

        if (error) throw error;

        const stats = {
            total: data?.length || 0,
            flagged: data?.filter(s => s.integrity_flag).length || 0,
            viva_required: data?.filter(s => s.status === 'viva_required').length || 0,
            avg_risk: data && data.length > 0
                ? data.reduce((sum, s) => sum + (s.risk_score || 0), 0) / data.length
                : 0,
            submissions: data,
        };

        return res.json(stats);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});
