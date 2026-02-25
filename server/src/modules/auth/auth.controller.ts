import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { localDb } from '../../lib/localDb';
import { supabase } from '../../lib/supabase';

const JWT_SECRET = process.env.JWT_SECRET || 'gradeguard-local-secret-change-in-prod';
const JWT_EXPIRES = '7d';

function makeToken(user: { id: string; email: string; role: string }) {
    return jwt.sign({ sub: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
}

// POST /api/auth/signup
export const signUp = async (req: Request, res: Response) => {
    try {
        const { email, password, full_name, role = 'student', institution } = req.body;
        if (!email || !password || !full_name) {
            return res.status(400).json({ error: 'email, password, and full_name are required' });
        }
        if (password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }

        const existing = localDb.prepare('SELECT id FROM local_users WHERE email = ?').get(email);
        if (existing) return res.status(400).json({ error: 'Email already registered' });

        let id = uuidv4(); // Fallback ID

        // SYNC: Create user in Supabase first to satisfy all foreign key relations (`auth.users` -> `profiles` -> `courses`)
        try {
            const { data: sbUser, error: sbErr } = await supabase.auth.admin.createUser({
                email,
                password,
                email_confirm: true,
                user_metadata: { full_name, role }
            });
            if (sbErr) {
                console.error('[signUp] Warning: Could not sync user to Supabase:', sbErr.message);
            } else if (sbUser?.user?.id) {
                id = sbUser.user.id; // Use Supabase's UUID so foreign keys match perfectly
            }
        } catch (err) {
            console.error('[signUp] Warning: Supabase admin sync failed:', err);
        }

        // For students: auto-enroll in all existing courses so they can see published assignments
        if (role === 'student') {
            try {
                const { data: allCourses } = await supabase.from('courses').select('id');
                if (allCourses && allCourses.length > 0) {
                    const enrollments = allCourses.map(c => ({ course_id: c.id, student_id: id }));
                    await supabase.from('enrollments').upsert(enrollments, { onConflict: 'course_id,student_id', ignoreDuplicates: true });
                    console.log(`[signUp] Auto-enrolled student in ${allCourses.length} courses`);
                }
            } catch (enrollErr) {
                console.error('[signUp] Warning: auto-enroll failed:', enrollErr);
            }
        }
        const password_hash = await bcrypt.hash(password, 10);

        localDb.prepare(
            'INSERT INTO local_users (id, email, password_hash, full_name, role, institution) VALUES (?, ?, ?, ?, ?, ?)'
        ).run(id, email, password_hash, full_name, role, institution || null);

        const token = makeToken({ id, email, role });
        const user = { id, email, user_metadata: { full_name, role } };
        const session = { access_token: token, user };
        const profile = { id, email, full_name, role, institution };

        return res.status(201).json({ user, session, profile });
    } catch (err: any) {
        console.error('[signUp]', err);
        return res.status(500).json({ error: err.message });
    }
};

// POST /api/auth/signin
export const signIn = async (req: Request, res: Response) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({ error: 'email and password are required' });
        }

        const user = localDb.prepare('SELECT * FROM local_users WHERE email = ?').get(email) as any;
        if (!user) return res.status(401).json({ error: 'Invalid email or password' });

        const valid = await bcrypt.compare(password, user.password_hash);
        if (!valid) return res.status(401).json({ error: 'Invalid email or password' });

        const token = makeToken({ id: user.id, email: user.email, role: user.role });
        const userObj = { id: user.id, email: user.email, user_metadata: { full_name: user.full_name, role: user.role } };
        const session = { access_token: token, user: userObj };
        const profile = { id: user.id, email: user.email, full_name: user.full_name, role: user.role, institution: user.institution };

        return res.json({ user: userObj, session, profile });
    } catch (err: any) {
        console.error('[signIn]', err);
        return res.status(500).json({ error: err.message });
    }
};

// GET /api/auth/profile
export const getProfile = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user?.id;
        if (!userId) return res.status(401).json({ error: 'Unauthorized' });

        const user = localDb.prepare('SELECT id, email, full_name, role, institution, created_at FROM local_users WHERE id = ?').get(userId) as any;
        if (!user) return res.status(404).json({ error: 'Profile not found' });

        return res.json({ id: user.id, email: user.email, full_name: user.full_name, role: user.role, institution: user.institution });
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
};

// POST /api/auth/profile
export const upsertProfile = async (req: Request, res: Response) => {
    try {
        const userId = (req as any).user?.id;
        if (!userId) return res.status(401).json({ error: 'Unauthorized' });

        const { full_name, institution } = req.body;
        localDb.prepare('UPDATE local_users SET full_name = ?, institution = ? WHERE id = ?').run(full_name, institution, userId);

        const user = localDb.prepare('SELECT id, email, full_name, role, institution FROM local_users WHERE id = ?').get(userId) as any;
        return res.json(user);
    } catch (err: any) {
        return res.status(500).json({ error: err.message });
    }
};
