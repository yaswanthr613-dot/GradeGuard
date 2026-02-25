import { Router } from 'express';
import { askQuizDoubt, getPublicQuiz, submitPublicQuiz } from './quiz.controller';

export const quizRouter = Router();

// GET  /api/quiz/:id        - Fetch public quiz (no auth)
quizRouter.get('/:id', getPublicQuiz);

// POST /api/quiz/:id/submit - Submit quiz answers (no auth, auto-graded)
quizRouter.post('/:id/submit', submitPublicQuiz);

// POST /api/quiz/:id/doubt  - Ask AI doubt after submission
quizRouter.post('/:id/doubt', askQuizDoubt);
