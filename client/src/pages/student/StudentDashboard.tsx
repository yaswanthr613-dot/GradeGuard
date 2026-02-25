import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/authStore';
import { submissionService } from '../../services/api';
import { Link } from 'react-router-dom';
import { BookOpen, Clock, CheckCircle, AlertTriangle, Mic, TrendingUp, MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';

function getRiskLabel(score: number) {
    if (score >= 0.65) return { label: 'High Risk', class: 'risk-high' };
    if (score >= 0.35) return { label: 'Medium', class: 'risk-medium' };
    return { label: 'Low', class: 'risk-low' };
}

function getStatusIcon(status: string) {
    switch (status) {
        case 'graded': return <CheckCircle className="h-4 w-4 text-success-500" />;
        case 'viva_required': return <Mic className="h-4 w-4 text-warning-500 animate-pulse" />;
        case 'flagged': return <AlertTriangle className="h-4 w-4 text-danger-500" />;
        default: return <Clock className="h-4 w-4 text-muted-foreground" />;
    }
}

export function StudentDashboard() {
    const { profile } = useAuthStore();
    const { data: submissions = [], isLoading } = useQuery({
        queryKey: ['my-submissions'],
        queryFn: submissionService.mine,
    });

    const stats = {
        total: submissions.length,
        graded: submissions.filter((s: { status: string }) => s.status === 'graded').length,
        vivaRequired: submissions.filter((s: { status: string }) => s.status === 'viva_required').length,
        avgGrade: submissions
            .filter((s: { grade: number | null }) => s.grade !== null)
            .reduce((sum: number, s: { grade: number }) => sum + s.grade, 0) /
            Math.max(submissions.filter((s: { grade: number | null }) => s.grade !== null).length, 1),
    };

    return (
        <div className="space-y-8">
            <div className="page-header">
                <h1>Welcome back, {profile?.full_name?.split(' ')[0]} 👋</h1>
                <p>Track your assignments, submissions, and integrity scores.</p>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: 'Total Submissions', value: stats.total, icon: BookOpen, color: 'text-primary' },
                    { label: 'Graded', value: stats.graded, icon: CheckCircle, color: 'text-success-500' },
                    { label: 'Viva Required', value: stats.vivaRequired, icon: Mic, color: 'text-warning-500' },
                    { label: 'Avg Grade', value: stats.avgGrade ? `${stats.avgGrade.toFixed(1)}%` : '—', icon: TrendingUp, color: 'text-accent' },
                ].map(({ label, value, icon: Icon, color }, i) => (
                    <motion.div
                        key={label}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className="stat-card"
                    >
                        <div className="flex items-center justify-between">
                            <span className="text-xs text-muted-foreground font-medium">{label}</span>
                            <Icon className={`h-4 w-4 ${color}`} />
                        </div>
                        <div className={`text-3xl font-bold ${color}`}>{value}</div>
                    </motion.div>
                ))}
            </div>

            {/* Viva warnings */}
            {stats.vivaRequired > 0 && (
                <div className="flex items-start gap-4 rounded-2xl border border-warning-500/30 bg-warning-50/5 p-5">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-warning-500/15">
                        <Mic className="h-5 w-5 text-warning-500" />
                    </div>
                    <div>
                        <h3 className="font-semibold text-warning-500">Viva Required</h3>
                        <p className="text-sm text-muted-foreground mt-0.5">
                            You have {stats.vivaRequired} submission(s) that require a verification interview before grading.
                        </p>
                    </div>
                </div>
            )}

            {/* Submissions table */}
            <div className="glass-card overflow-hidden">
                <div className="px-6 py-4 border-b border-border/60">
                    <h2 className="font-semibold text-foreground">Recent Submissions</h2>
                </div>
                {isLoading ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                    </div>
                ) : submissions.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-16 text-center gap-3">
                        <BookOpen className="h-12 w-12 text-muted-foreground/30" />
                        <p className="text-muted-foreground">No submissions yet.</p>
                        <Link to="/assignments" className="btn-primary text-sm">Browse Assignments</Link>
                    </div>
                ) : (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Assignment</th>
                                <th>Submitted</th>
                                <th>Status</th>
                                <th>Risk Score</th>
                                <th>Grade</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {submissions.map((sub: {
                                id: string;
                                assignments: { title: string } | null;
                                submission_time: string;
                                status: string;
                                risk_score: number;
                                grade: number | null;
                            }) => {
                                const risk = getRiskLabel(sub.risk_score || 0);
                                return (
                                    <tr key={sub.id}>
                                        <td className="font-medium text-foreground">
                                            {sub.assignments?.title || '—'}
                                        </td>
                                        <td className="text-muted-foreground text-xs">
                                            {new Date(sub.submission_time).toLocaleDateString()}
                                        </td>
                                        <td>
                                            <div className="flex items-center gap-1.5">
                                                {getStatusIcon(sub.status)}
                                                <span className="capitalize text-xs">{sub.status.replace(/_/g, ' ')}</span>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${risk.class}`}>
                                                {risk.label}
                                            </span>
                                        </td>
                                        <td className="font-semibold">
                                            {sub.grade !== null ? `${sub.grade}` : '—'}
                                        </td>
                                        <td>
                                            {sub.status === 'viva_required' ? (
                                                <Link
                                                    to={`/viva/${sub.id}`}
                                                    className="btn-danger text-xs px-3 py-1.5 animate-risk-pulse flex items-center justify-center gap-1.5 w-max"
                                                >
                                                    <Mic className="h-3.5 w-3.5" />
                                                    Take Viva
                                                </Link>
                                            ) : (
                                                <Link
                                                    to={`/viva/${sub.id}`}
                                                    className="btn-secondary text-xs px-3 py-1.5 flex items-center justify-center gap-1.5 w-max"
                                                >
                                                    <MessageSquare className="h-3.5 w-3.5" />
                                                    AI Chat
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
