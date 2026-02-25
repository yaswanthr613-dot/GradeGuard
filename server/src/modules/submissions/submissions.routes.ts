import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import * as ctrl from './submissions.controller';

export const submissionsRouter = Router();

submissionsRouter.use(authenticate);

// POST /api/submissions                  - Submit assignment
submissionsRouter.post('/', ctrl.createSubmission);

// GET /api/submissions/:id               - Get submission detail
submissionsRouter.get('/:id', ctrl.getSubmission);

// GET /api/submissions/assignment/:id    - Get all submissions for an assignment (instructor)
submissionsRouter.get('/assignment/:id', requireInstructor, ctrl.getSubmissionsByAssignment);

// GET /api/submissions/student/me        - Get own submissions
submissionsRouter.get('/student/me', ctrl.getMySubmissions);

// POST /api/submissions/:id/save         - Save incremental version
submissionsRouter.post('/:id/save', ctrl.saveVersion);
