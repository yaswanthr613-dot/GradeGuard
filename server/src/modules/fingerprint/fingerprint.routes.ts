import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';
import { computeFingerprint } from './fingerprint.service';

export const fingerprintRouter = Router();
fingerprintRouter.use(authenticate);

// POST /api/fingerprint/update  - Update student fingerprint from submission
fingerprintRouter.post('/update', async (req: AuthRequest, res: Response) => {
    try {
        const { submission_id } = req.body;

        const { data: submission } = await supabase
            .from('submissions')
            .select('content, student_id, assignment_id')
            .eq('id', submission_id)
            .single();

        if (!submission) return res.status(404).json({ error: 'Submission not found' });

        const fp = computeFingerprint(submission.content || '');

        const { data, error } = await supabase
            .from('writing_fingerprints')
            .insert({
                student_id: submission.student_id,
                assignment_id: submission.assignment_id,
                avg_sentence_length: fp.avg_sentence_length,
                avg_word_length: fp.avg_word_length,
                vocabulary_richness: fp.vocabulary_richness,
                comment_density: fp.comment_density,
                nesting_depth_avg: fp.nesting_depth_avg,
                avg_identifier_length: fp.avg_identifier_length,
            })
            .select()
            .single();

        if (error) throw error;
        return res.status(201).json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});

// GET /api/fingerprint/student/:studentId  - Get fingerprint history (instructor)
fingerprintRouter.get('/student/:studentId', requireInstructor, async (_req: AuthRequest, res: Response) => {
    try {
        const studentId = _req.params.studentId;
        const { data, error } = await supabase
            .from('writing_fingerprints')
            .select('*')
            .eq('student_id', studentId)
            .order('created_at', { ascending: false });

        if (error) throw error;
        return res.json(data);
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});
