import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';

export const behaviorRouter = Router();
behaviorRouter.use(authenticate);

// POST /api/behavior/session  - Save a behavior session (can be called mid-session)
behaviorRouter.post('/session', async (req: AuthRequest, res: Response) => {
    const { submission_id, ...metrics } = req.body;
    const { data, error } = await supabase
        .from('behavior_sessions')
        .insert({ submission_id, ...metrics })
        .select()
        .single();

    if (error) return res.status(400).json({ error: error.message });
    return res.status(201).json(data);
});

// GET /api/behavior/submission/:submissionId  - Get session for a submission
behaviorRouter.get('/submission/:submissionId', requireInstructor, async (req, res) => {
    const { data, error } = await supabase
        .from('behavior_sessions')
        .select('*')
        .eq('submission_id', req.params.submissionId)
        .single();

    if (error || !data) return res.status(404).json({ error: 'Session not found' });
    return res.json(data);
});

// GET /api/behavior/student/:studentId  - Get all sessions for a student (instructor)
behaviorRouter.get('/student/:studentId', requireInstructor, async (req, res) => {
    const { data, error } = await supabase
        .from('behavior_sessions')
        .select('*, submissions!inner(assignment_id)')
        .eq('submissions.student_id', req.params.studentId)
        .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
});
