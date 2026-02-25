import OpenAI from 'openai';
import dotenv from 'dotenv';
dotenv.config();

/**
 * OpenRouter client — uses the OpenAI-compatible API.
 * Route: https://openrouter.ai/api/v1
 * Model: any model available on OpenRouter.
 */
export const openrouter = new OpenAI({
    baseURL: 'https://openrouter.ai/api/v1',
    apiKey: process.env.OPENROUTER_API_KEY || '',
    defaultHeaders: {
        'HTTP-Referer': 'https://gradeguard.dev',
        'X-Title': 'GradeGuard',
    },
});

/** Default model for general chat — free tier on OpenRouter */
export const CHAT_MODEL = 'deepseek/deepseek-chat-v3-0324:free';

/** Smarter model for grading / evaluation tasks — free tier on OpenRouter */
export const GRADE_MODEL = 'deepseek/deepseek-chat-v3-0324:free';
