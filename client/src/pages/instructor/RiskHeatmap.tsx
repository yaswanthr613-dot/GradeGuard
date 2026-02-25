import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useParams, Link } from 'react-router-dom';
import { riskService } from '../../services/api';
import { assignmentService } from '../../services/api';
import { AlertTriangle, Mic, CheckCircle, Clock, ExternalLink } from 'lucide-react';
import { motion } from 'framer-motion';

export function RiskHeatmap() {
    const { id: assignmentId } = useParams<{ id: string }>();

    const { data: heatmapData = [], isLoading } = useQuery({
        queryKey: ['heatmap', assignmentId],
        queryFn: () => riskService.heatmap(assignmentId!),
    });

    const { data: assignment } = useQuery({
        queryKey: ['assignment', assignmentId],
        queryFn: () => assignmentService.get(assignmentId!),
    });

    const flagged = heatmapData.filter((s: { integrity_flag: boolean }) => s.integrity_flag);
    const clean = heatmapData.filter((s: { integrity_flag: boolean }) => !s.integrity_flag);

    return (
        <div className="space-y-6">
            <div className="page-header">
                <h1>Risk Heatmap</h1>
                <p className="text-muted-foreground">{assignment?.title} — {heatmapData.length} submissions analyzed</p>
            </div>

            <div className="grid grid-cols-3 gap-4">
                {[
                    { label: 'Total', value: heatmapData.length, color: 'text-foreground' },
                    { label: 'Flagged', value: flagged.length, color: 'text-danger-500' },
                    { label: 'Clean', value: clean.length, color: 'text-success-500' },
                ].map(({ label, value, color }) => (
                    <div key={label} className="stat-card text-center">
                        <div className={`text-3xl font-bold ${color}`}>{value}</div>
                        <div className="text-xs text-muted-foreground mt-1">{label}</div>
                    </div>
                ))}
            </div>

            {isLoading ? (
                <div className="flex justify-center py-24">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
            ) : (
                <div className="glass-card overflow-hidden">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Student</th>
                                <th>Risk Score</th>
                                <th>Paste Events</th>
                                <th>Tab Switches</th>
                                <th>Similarity</th>
                                <th>Status</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {heatmapData.map((row: {
                                id: string;
                                profiles: { full_name: string } | null;
                                risk_score: number;
                                integrity_flag: boolean;
                                status: string;
                                behavior_sessions: Array<{ copy_paste_events: number; focus_lost_count: number }> | null;
                                similarity_reports: Array<{ structural_similarity_max: number }> | null;
                            }, i: number) => {
                                const behavior = row.behavior_sessions?.[0];
                                const similarity = row.similarity_reports?.[0];
                                const riskPct = Math.round((row.risk_score || 0) * 100);

                                return (
                                    <motion.tr
                                        key={row.id}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: i * 0.03 }}
                                    >
                                        <td className="font-medium">{row.profiles?.full_name || '—'}</td>
                                        <td>
                                            <div className="flex items-center gap-2">
                                                <div className="h-2 w-16 rounded-full bg-muted overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full ${riskPct >= 65 ? 'bg-danger-500' : riskPct >= 35 ? 'bg-warning-500' : 'bg-success-500'}`}
                                                        style={{ width: `${riskPct}%` }}
                                                    />
                                                </div>
                                                <span className="text-xs font-mono text-muted-foreground">{riskPct}%</span>
                                            </div>
                                        </td>
                                        <td className="text-muted-foreground text-sm">{behavior?.copy_paste_events ?? '—'}</td>
                                        <td className="text-muted-foreground text-sm">{behavior?.focus_lost_count ?? '—'}</td>
                                        <td className="text-muted-foreground text-sm">
                                            {similarity ? `${Math.round(similarity.structural_similarity_max * 100)}%` : '—'}
                                        </td>
                                        <td>
                                            {row.status === 'viva_required' ? (
                                                <span className="flex items-center gap-1 text-xs text-warning-500">
                                                    <Mic className="h-3.5 w-3.5" /> Viva
                                                </span>
                                            ) : row.status === 'graded' ? (
                                                <span className="flex items-center gap-1 text-xs text-success-500">
                                                    <CheckCircle className="h-3.5 w-3.5" /> Graded
                                                </span>
                                            ) : row.integrity_flag ? (
                                                <span className="flex items-center gap-1 text-xs text-danger-500">
                                                    <AlertTriangle className="h-3.5 w-3.5" /> Flagged
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                    <Clock className="h-3.5 w-3.5" /> Pending
                                                </span>
                                            )}
                                        </td>
                                        <td>
                                            <Link to={`/instructor/submissions/${row.id}`} className="btn-secondary text-xs px-2.5 py-1">
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </Link>
                                        </td>
                                    </motion.tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
