import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { supabase } from '../../lib/supabase';
import { evaluateVivaAnswers } from './viva.service';

export const vivaRouter = Router();
vivaRouter.use(authenticate);

// GET /api/viva/submission/:submissionId  - Get viva session for a submission
vivaRouter.get('/submission/:submissionId', async (req: AuthRequest, res: Response) => {
    const { submissionId } = req.params;
    const { data, error } = await supabase
        .from('viva_sessions')
        .select('*')
        .eq('submission_id', submissionId)
        .single();

    if (error || !data) return res.status(404).json({ error: 'Viva session not found' });
    return res.json(data);
});

// POST /api/viva/:sessionId/submit  - Submit viva answers
vivaRouter.post('/:sessionId/submit', async (req: AuthRequest, res: Response) => {
    try {
        const { sessionId } = req.params;
        const { answers } = req.body;

        const score = await evaluateVivaAnswers(sessionId, answers);

        // Update submission status
        const { data: vivaRow } = await supabase
            .from('viva_sessions')
            .select('submission_id')
            .eq('id', sessionId)
            .single();

        if (vivaRow) {
            await supabase
                .from('submissions')
                .update({ status: 'viva_complete' })
                .eq('id', vivaRow.submission_id);
        }

        return res.json({ score, message: 'Viva submitted and evaluated' });
    } catch (err) {
        return res.status(500).json({ error: (err as Error).message });
    }
});
