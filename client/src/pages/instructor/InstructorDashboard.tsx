import { useQuery } from '@tanstack/react-query';
import { riskService, gradingService } from '../../services/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { Users, AlertTriangle, Mic, TrendingUp, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useAuthStore } from '../../store/authStore';

function RiskBar({ value }: { value: number }) {
    const color = value >= 0.65 ? 'bg-danger-500' : value >= 0.35 ? 'bg-warning-500' : 'bg-success-500';
    return (
        <div className="flex items-center gap-2">
            <div className="h-2 flex-1 rounded-full bg-muted overflow-hidden">
                <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${value * 100}%` }} />
            </div>
            <span className="text-xs font-mono w-10 text-right text-muted-foreground">
                {(value * 100).toFixed(0)}%
            </span>
        </div>
    );
}

export function InstructorDashboard() {
    const { profile } = useAuthStore();
    const { data: dashData, isLoading } = useQuery({
        queryKey: ['risk-dashboard'],
        queryFn: riskService.dashboard,
    });
    const { data: pending = [] } = useQuery({
        queryKey: ['pending-grading'],
        queryFn: gradingService.pending,
    });

    const chartData = dashData?.submissions
        ?.slice(0, 20)
        .map((s: { id: string; risk_score: number }) => ({
            id: s.id.slice(0, 8),
            risk: Math.round((s.risk_score || 0) * 100),
        })) || [];

    return (
        <div className="space-y-8">
            <div className="page-header">
                <h1>Instructor Dashboard</h1>
                <p>Monitor submissions, risk scores, and pending viva sessions.</p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                    { label: 'Total Submissions', value: dashData?.total || 0, icon: Users, color: 'text-primary' },
                    { label: 'Flagged', value: dashData?.flagged || 0, icon: AlertTriangle, color: 'text-danger-500' },
                    { label: 'Viva Required', value: dashData?.viva_required || 0, icon: Mic, color: 'text-warning-500' },
                    { label: 'Pending Review', value: pending.length || 0, icon: FileText, color: 'text-accent' },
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

            {/* Avg Risk Score */}
            {dashData?.avg_risk !== undefined && (
                <div className="glass-card p-6 space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-foreground">Average Risk Score</h3>
                        <TrendingUp className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <RiskBar value={dashData.avg_risk} />
                    <p className="text-xs text-muted-foreground">Across all your assignments</p>
                </div>
            )}

            {/* Risk chart */}
            {chartData.length > 0 && (
                <div className="glass-card p-6 space-y-4">
                    <h3 className="font-semibold">Risk Score Distribution</h3>
                    <div className="h-48">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} barSize={16}>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                                <XAxis dataKey="id" tick={{ fontSize: 10, fill: '#666' }} />
                                <YAxis tick={{ fontSize: 10, fill: '#666' }} domain={[0, 100]} />
                                <Tooltip
                                    contentStyle={{ background: '#1a1730', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                                    labelStyle={{ color: '#aaa' }}
                                />
                                <Bar dataKey="risk" radius={[6, 6, 0, 0]}>
                                    {chartData.map((d: { risk: number }, i: number) => (
                                        <Cell
                                            key={i}
                                            fill={d.risk >= 65 ? 'hsl(0,84%,60%)' : d.risk >= 35 ? 'hsl(38,92%,50%)' : 'hsl(142,71%,45%)'}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            {/* Pending grading */}
            <div className="glass-card overflow-hidden">
                <div className="px-6 py-4 border-b border-border/60 flex items-center justify-between">
                    <h3 className="font-semibold">Pending Review</h3>
                    <span className="text-xs text-muted-foreground">{pending.length} submissions</span>
                </div>
                {pending.length === 0 ? (
                    <div className="flex flex-col items-center py-12 gap-2 text-muted-foreground">
                        <FileText className="h-8 w-8 opacity-30" />
                        <p className="text-sm">All caught up! No pending reviews.</p>
                    </div>
                ) : (
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Assignment</th>
                                <th>Risk</th>
                                <th>Status</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {pending.slice(0, 10).map((sub: {
                                id: string;
                                profiles: { full_name: string } | null;
                                assignments: { title: string } | null;
                                risk_score: number;
                                status: string;
                            }) => (
                                <tr key={sub.id}>
                                    <td className="font-medium">{sub.profiles?.full_name || '—'}</td>
                                    <td className="text-muted-foreground">{sub.assignments?.title || '—'}</td>
                                    <td>
                                        <span className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${sub.risk_score >= 0.65 ? 'risk-high' : sub.risk_score >= 0.35 ? 'risk-medium' : 'risk-low'
                                            }`}>
                                            {(sub.risk_score * 100).toFixed(0)}%
                                        </span>
                                    </td>
                                    <td className="text-xs text-muted-foreground capitalize">{sub.status.replace(/_/g, ' ')}</td>
                                    <td>
                                        <Link to={`/instructor/submissions/${sub.id}`} className="btn-secondary text-xs px-3 py-1.5">
                                            Review
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
