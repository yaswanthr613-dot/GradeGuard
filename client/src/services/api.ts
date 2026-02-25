import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({ baseURL: BASE_URL });

// Attach Authentication JWT to every request
api.interceptors.request.use((config) => {
    const session = useAuthStore.getState().session;
    if (session?.access_token) {
        config.headers.Authorization = `Bearer ${session.access_token}`;
    }
    return config;
});

// ── Courses ────────────────────────────────────
export const courseService = {
    list: () => api.get('/courses').then(r => r.data),
    get: (id: string) => api.get(`/courses/${id}`).then(r => r.data),
    create: (data: Record<string, unknown>) => api.post('/courses', data).then(r => r.data),
    update: (id: string, data: Record<string, unknown>) => api.patch(`/courses/${id}`, data).then(r => r.data),
    delete: (id: string) => api.delete(`/courses/${id}`).then(r => r.data),
    enrollments: (id: string) => api.get(`/courses/${id}/enrollments`).then(r => r.data),
    enroll: (courseId: string, student_id?: string) =>
        api.post(`/courses/${courseId}/enroll`, student_id ? { student_id } : {}).then(r => r.data),
};

// ── Assignments ────────────────────────────────
export const assignmentService = {
    list: () => api.get('/assignments').then(r => r.data),
    get: (id: string) => api.get(`/assignments/${id}`).then(r => r.data),
    create: (data: Record<string, unknown>) => api.post('/assignments', data).then(r => r.data),
    update: (id: string, data: Record<string, unknown>) => api.patch(`/assignments/${id}`, data).then(r => r.data),
    delete: (id: string) => api.delete(`/assignments/${id}`).then(r => r.data),
    publish: (id: string) => api.post(`/assignments/${id}/publish`).then(r => r.data),
    submissions: (id: string) => api.get(`/assignments/${id}/submissions`).then(r => r.data),
};

// ── Submissions ────────────────────────────────
export const submissionService = {
    create: (data: Record<string, unknown>) => api.post('/submissions', data).then(r => r.data),
    get: (id: string) => api.get(`/submissions/${id}`).then(r => r.data),
    mine: () => api.get('/submissions/student/me').then(r => r.data),
    byAssignment: (id: string) => api.get(`/submissions/assignment/${id}`).then(r => r.data),
    saveVersion: (id: string, content: string) => api.post(`/submissions/${id}/save`, { content }).then(r => r.data),
};

// ── Viva ───────────────────────────────────────
export const vivaService = {
    getBySubmission: (submissionId: string) => api.get(`/viva/submission/${submissionId}`).then(r => r.data),
    submitAnswers: (sessionId: string, answers: unknown[]) =>
        api.post(`/viva/${sessionId}/submit`, { answers }).then(r => r.data),
};

// ── Risk / Analytics ───────────────────────────
export const riskService = {
    heatmap: (assignmentId: string) => api.get(`/risk/heatmap/${assignmentId}`).then(r => r.data),
    dashboard: () => api.get('/risk/dashboard').then(r => r.data),
};

// ── Grading ────────────────────────────────────
export const gradingService = {
    grade: (submissionId: string, data: Record<string, unknown>) =>
        api.post(`/grading/${submissionId}`, data).then(r => r.data),
    pending: () => api.get('/grading/pending').then(r => r.data),
    autoGrade: (submissionId: string) =>
        api.post(`/grading/${submissionId}/auto-grade`).then(r => r.data),
    assignmentGrades: (assignmentId: string) =>
        api.get(`/grading/assignment/${assignmentId}`).then(r => r.data),
};

// ── MCQ Questions (instructor manages, students read) ─
export const mcqService = {
    listQuestions: (assignmentId: string) =>
        api.get(`/assignments/${assignmentId}/questions`).then(r => r.data),
    createQuestion: (assignmentId: string, data: Record<string, unknown>) =>
        api.post(`/assignments/${assignmentId}/questions`, data).then(r => r.data),
    deleteQuestion: (assignmentId: string, qid: string) =>
        api.delete(`/assignments/${assignmentId}/questions/${qid}`).then(r => r.data),
};

// ── Public Quiz (no auth) ──────────────────────────
const API_BASE = import.meta.env.VITE_API_URL || '/api';
export const quizService = {
    getQuiz: (id: string) => fetch(`${API_BASE}/quiz/${id}`).then(r => r.json()),
    submit: (id: string, body: Record<string, unknown>) =>
        fetch(`${API_BASE}/quiz/${id}/submit`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }).then(r => r.json()),
    askDoubt: (id: string, body: Record<string, unknown>) =>
        fetch(`${API_BASE}/quiz/${id}/doubt`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        }).then(async r => {
            const data = await r.json();
            if (!r.ok) {
                throw new Error(data?.error || 'Failed to get AI response.');
            }
            return data;
        }),
};

export default api;

