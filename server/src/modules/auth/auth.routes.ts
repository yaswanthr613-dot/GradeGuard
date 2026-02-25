import { Router } from 'express';
import { signUp, signIn, getProfile, upsertProfile } from './auth.controller';
import { authenticate } from '../../middleware/auth';

export const authRouter = Router();

// Public routes (no auth needed)
authRouter.post('/signup', signUp);
authRouter.post('/signin', signIn);

// Protected routes
authRouter.get('/profile', authenticate, getProfile);
authRouter.post('/profile', authenticate, upsertProfile);
