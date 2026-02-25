import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireInstructor } from '../../middleware/role-check';
import * as ctrl from './assignments.controller';

export const assignmentsRouter = Router();

assignmentsRouter.use(authenticate);

// GET /api/assignments                 - List assignments (student: enrolled, instructor: own courses)
assignmentsRouter.get('/', ctrl.listAssignments);

// GET /api/assignments/:id             - Get single assignment
assignmentsRouter.get('/:id', ctrl.getAssignment);

// POST /api/assignments                - Create assignment (instructor+)
assignmentsRouter.post('/', requireInstructor, ctrl.createAssignment);

// PATCH /api/assignments/:id           - Update assignment (instructor+)
assignmentsRouter.patch('/:id', requireInstructor, ctrl.updateAssignment);

// DELETE /api/assignments/:id          - Delete assignment (instructor+)
assignmentsRouter.delete('/:id', requireInstructor, ctrl.deleteAssignment);

// POST /api/assignments/:id/publish    - Publish assignment
assignmentsRouter.post('/:id/publish', requireInstructor, ctrl.publishAssignment);

// GET  /api/assignments/:id/submissions - List all submissions for an assignment (instructor only)
assignmentsRouter.get('/:id/submissions', requireInstructor, ctrl.getAssignmentSubmissions);

// GET  /api/assignments/:id/questions  - Fetch MCQ questions (strips answers for students)
assignmentsRouter.get('/:id/questions', ctrl.getQuestions);

// POST /api/assignments/:id/questions  - Add a question (instructor only)
assignmentsRouter.post('/:id/questions', requireInstructor, ctrl.createQuestion);

// DELETE /api/assignments/:id/questions/:qid - Delete a question (instructor only)
assignmentsRouter.delete('/:id/questions/:qid', requireInstructor, ctrl.deleteQuestion);

