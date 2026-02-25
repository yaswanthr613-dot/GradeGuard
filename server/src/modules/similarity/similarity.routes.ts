import { Router, Response } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';

export const similarityRouter = Router();
similarityRouter.use(authenticate);

// GET /api/similarity/report/:submissionId
similarityRouter.get('/report/:submissionId', requireInstructor, async (req: AuthRequest, res: Response) => {
    const { submissionId } = req.params;
    const { data, error } = await supabase
        .from('similarity_reports')
        .select('*')
        .eq('submission_id', submissionId)
        .single();

    if (error || !data) return res.status(404).json({ error: 'Report not found' });
    return res.json(data);
});

// GET /api/similarity/assignment/:assignmentId  - Risk overview for all submissions
similarityRouter.get('/assignment/:assignmentId', requireInstructor, async (req, res) => {
    const { assignmentId } = req.params;

    const { data, error } = await supabase
        .from('submissions')
        .select(`
      id, student_id, risk_score, integrity_flag, status,
      profiles!student_id(full_name),
      similarity_reports(structural_similarity_max, semantic_similarity_max, fingerprint_deviation)
    `)
        .eq('assignment_id', assignmentId)
        .order('risk_score', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.json(data);
});
