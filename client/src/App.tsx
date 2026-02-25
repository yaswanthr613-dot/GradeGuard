import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from './store/authStore';

import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { StudentDashboard } from './pages/student/StudentDashboard';
import { AssignmentsPage } from './pages/student/AssignmentsPage';
import { SubmissionPage } from './pages/student/SubmissionPage';
import { VivaPage } from './pages/student/VivaPage';
import { InstructorDashboard } from './pages/instructor/InstructorDashboard';
import { InstructorCourses } from './pages/instructor/InstructorCourses';
import { InstructorAssignments } from './pages/instructor/InstructorAssignments';
import { SubmissionReview } from './pages/instructor/SubmissionReview';
import { RiskHeatmap } from './pages/instructor/RiskHeatmap';
import { QuizPage } from './pages/QuizPage';

function ProtectedRoute({ children, roles }: { children: React.ReactNode; roles?: string[] }) {
    const { user, profile, loading } = useAuthStore();

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    <p className="text-muted-foreground text-sm">Loading...</p>
                </div>
            </div>
        );
    }

    if (!user) return <Navigate to="/login" replace />;
    if (roles && profile && !roles.includes(profile.role)) {
        return <Navigate to="/" replace />;
    }
    return <>{children}</>;
}

export default function App() {
    const { session, loadProfile, setLoading } = useAuthStore();

    useEffect(() => {
        // Hydrate from persisted session in zustand store — no Supabase call needed
        if (session?.user) {
            loadProfile(session.user.id).finally(() => setLoading(false));
        } else {
            setLoading(false);
        }
    }, []);

    return (
        <Routes>
            {/* Public quiz (no auth required) */}
            <Route path="/quiz/:id" element={<QuizPage />} />

            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Student Routes */}
            <Route path="/" element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
                <Route index element={<Navigate to="/dashboard" replace />} />
                <Route path="dashboard" element={<StudentDashboard />} />
                <Route path="assignments" element={<AssignmentsPage />} />
                <Route path="assignments/:id/submit" element={<SubmissionPage />} />
                <Route path="viva/:submissionId" element={<VivaPage />} />
            </Route>

            {/* Instructor Routes */}
            <Route path="/instructor" element={
                <ProtectedRoute roles={['instructor', 'admin']}>
                    <AppLayout isInstructor />
                </ProtectedRoute>
            }>
                <Route index element={<Navigate to="/instructor/dashboard" replace />} />
                <Route path="dashboard" element={<InstructorDashboard />} />
                <Route path="courses" element={<InstructorCourses />} />
                <Route path="assignments" element={<InstructorAssignments />} />
                <Route path="submissions/:id" element={<SubmissionReview />} />
                <Route path="assignments/:id/risk" element={<RiskHeatmap />} />
            </Route>
        </Routes>
    );
}
