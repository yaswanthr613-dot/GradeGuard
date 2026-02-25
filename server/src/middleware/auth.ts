import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { localDb } from '../lib/localDb';

const JWT_SECRET = process.env.JWT_SECRET || 'gradeguard-local-secret-change-in-prod';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        email: string;
        role: string;
        full_name?: string;
    };
}

export async function authenticate(req: AuthRequest, res: Response, next: NextFunction) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Missing or invalid authorization header' });
        }

        const token = authHeader.split(' ')[1];

        let decoded: any;
        try {
            decoded = jwt.verify(token, JWT_SECRET);
        } catch {
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        const userId = decoded.sub;
        const user = localDb.prepare('SELECT id, email, role, full_name FROM local_users WHERE id = ?').get(userId) as any;

        if (!user) {
            return res.status(401).json({ error: 'User not found' });
        }

        req.user = { id: user.id, email: user.email, role: user.role, full_name: user.full_name };
        next();
    } catch (err) {
        console.error('[AUTH MIDDLEWARE]', err);
        return res.status(500).json({ error: 'Authentication failed' });
    }
}
