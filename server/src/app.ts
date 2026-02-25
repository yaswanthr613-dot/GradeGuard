import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import { authRouter } from './modules/auth/auth.routes';
import { coursesRouter } from './modules/courses/courses.routes';
import { assignmentsRouter } from './modules/assignments/assignments.routes';
import { submissionsRouter } from './modules/submissions/submissions.routes';
import { behaviorRouter } from './modules/behavior/behavior.routes';
import { fingerprintRouter } from './modules/fingerprint/fingerprint.routes';
import { similarityRouter } from './modules/similarity/similarity.routes';
import { riskEngineRouter } from './modules/risk-engine/risk-engine.routes';
import { vivaRouter } from './modules/viva/viva.routes';
import { gradingRouter } from './modules/grading/grading.routes';
import { quizRouter } from './modules/quiz/quiz.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// ── Security ──────────────────────────────────────────────
app.use(helmet());
app.use(cors({
    origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
    credentials: true,
}));

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 200,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.' },
});
app.use(limiter);

// ── Body parsing ──────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Logging ───────────────────────────────────────────────
if (process.env.NODE_ENV !== 'test') {
    app.use(morgan('combined'));
}

// ── Health check ──────────────────────────────────────────
app.get('/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), version: '1.0.0' });
});

// ── API Routes ────────────────────────────────────────────
const api = express.Router();

api.use('/auth', authRouter);
api.use('/courses', coursesRouter);
api.use('/assignments', assignmentsRouter);
api.use('/submissions', submissionsRouter);
api.use('/behavior', behaviorRouter);
api.use('/fingerprint', fingerprintRouter);
api.use('/similarity', similarityRouter);
api.use('/risk', riskEngineRouter);
api.use('/viva', vivaRouter);
api.use('/grading', gradingRouter);
api.use('/quiz', quizRouter);

app.use('/api', api);

// ── 404 handler ───────────────────────────────────────────
app.use((_req, res) => {
    res.status(404).json({ error: 'Route not found' });
});

// ── Global error handler ──────────────────────────────────
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[ERROR]', err.message, err.stack);
    res.status(500).json({
        error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    });
});


export default app;
