import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';

export function requireRole(...roles: string[]) {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Not authenticated' });
        }
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({
                error: `Access denied. Required role: ${roles.join(' or ')}`,
            });
        }
        next();
    };
}

export const requireInstructor = requireRole('instructor', 'admin');
export const requireAdmin = requireRole('admin');
export const requireStudent = requireRole('student', 'instructor', 'admin');
