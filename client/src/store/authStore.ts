import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface Profile {
    id: string;
    role: 'student' | 'instructor' | 'admin';
    full_name: string;
    institution?: string;
    avatar_url?: string;
}

interface AuthState {
    user: any | null;
    session: any | null;
    profile: Profile | null;
    loading: boolean;
    setUser: (user: any | null) => void;
    setSession: (session: any | null) => void;
    setProfile: (profile: Profile | null) => void;
    setLoading: (loading: boolean) => void;
    signIn: (email: string, password: string) => Promise<void>;
    signUp: (email: string, password: string, fullName: string, role: string) => Promise<void>;
    signOut: () => Promise<void>;
    loadProfile: (userId: string) => Promise<void>;
}

const API_URL = (import.meta as any).env?.VITE_API_URL || '/api';

async function apiFetch(path: string, options?: RequestInit) {
    const res = await fetch(`${API_URL}${path}`, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
}

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            session: null,
            profile: null,
            loading: false,

            setUser: (user) => set({ user }),
            setSession: (session) => set({ session }),
            setProfile: (profile) => set({ profile }),
            setLoading: (loading) => set({ loading }),

            signIn: async (email, password) => {
                set({ loading: true });
                try {
                    const data = await apiFetch('/auth/signin', {
                        method: 'POST',
                        body: JSON.stringify({ email, password }),
                    });
                    set({
                        user: data.user,
                        session: data.session,
                        profile: data.profile,
                        loading: false,
                    });
                } finally {
                    set({ loading: false });
                }
            },

            signUp: async (email, password, fullName, role) => {
                set({ loading: true });
                try {
                    const data = await apiFetch('/auth/signup', {
                        method: 'POST',
                        body: JSON.stringify({ email, password, full_name: fullName, role }),
                    });
                    set({
                        user: data.user,
                        session: data.session,
                        profile: data.profile,
                        loading: false,
                    });
                } finally {
                    set({ loading: false });
                }
            },

            signOut: async () => {
                set({ user: null, session: null, profile: null });
            },

            loadProfile: async (_userId?: string) => {
                try {
                    const session = get().session;
                    if (!session?.access_token) return;
                    const res = await fetch(`${API_URL}/auth/profile`, {
                        headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${session.access_token}`,
                        },
                    });
                    if (res.ok) {
                        const profile = await res.json();
                        set({ profile });
                    }
                } catch (_) { }
            },
        }),
        {
            name: 'auth-store',
            partialize: (state) => ({
                profile: state.profile,
                user: state.user,
                session: state.session,
            }),
        }
    )
);
