import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { submissionService, gradingService } from '../../services/api';
import { CheckCircle, AlertTriangle, Mic, FileText, Sparkles } from 'lucide-react';

export function SubmissionReview() {
    const { id } = useParams<{ id: string }>();
    const qc = useQueryClient();
    const [grade, setGrade] = useState('');
    const [feedback, setFeedback] = useState('');

    const { data: submission, isLoading } = useQuery({
        queryKey: ['submission', id],
        queryFn: () => submissionService.get(id!),
    });

    const gradeMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => gradingService.grade(id!, data),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['submission', id] }),
    });

    const autoGradeMutation = useMutation({
        mutationFn: () => gradingService.autoGrade(id!),
        onSuccess: (result: { grade: number; feedback: string }) => {
            setGrade(String(result.grade));
            setFeedback(result.feedback.replace(/^\[AI Draft\] /, ''));
        },
    });

    const handleGrade = (e: React.FormEvent) => {
        e.preventDefault();
        gradeMutation.mutate({ grade: parseFloat(grade), feedback });
    };

    if (isLoading) {
        return <div className="flex justify-center py-24"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
    }

    if (!submission) return null;

    const riskPct = Math.round((submission.risk_score || 0) * 100);
    const behavior = submission.behavior_sessions?.[0];
    const similarity = submission.similarity_reports?.[0];
    const viva = submission.viva_sessions?.[0];

    return (
        <div className="max-w-5xl space-y-6">
            <div className="page-header">
                <h1>Submission Review</h1>
                <p>Student submission with integrity analysis.</p>
            </div>

            {/* Risk banner */}
            {submission.integrity_flag && (
                <div className="flex items-start gap-4 rounded-2xl border border-danger-500/30 bg-danger-500/5 p-5">
                    <AlertTriangle className="h-5 w-5 text-danger-500 flex-shrink-0 mt-0.5" />
                    <div>
                        <h3 className="font-semibold text-danger-500">Integrity Flag Active</h3>
                        <p className="text-sm text-muted-foreground">Risk score: {riskPct}%</p>
                    </div>
                </div>
            )}

            <div className="grid lg:grid-cols-3 gap-6">
                {/* Submission content */}
                <div className="lg:col-span-2 space-y-4">
                    <div className="glass-card p-6 space-y-3">
                        <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                            <FileText className="h-4 w-4" /> Submission Content
                        </h3>
                        <pre className="text-sm text-foreground whitespace-pre-wrap bg-muted/30 rounded-xl p-4 overflow-auto max-h-96 mono">
                            {submission.content || '(empty)'}
                        </pre>
                    </div>

                    {/* Viva transcript */}
                    {viva && viva.completed && (
                        <div className="glass-card p-6 space-y-3">
                            <h3 className="font-semibold text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                                <Mic className="h-4 w-4 text-warning-500" /> Viva Transcript
                            </h3>
                            <div className="text-xs rounded-lg bg-muted/30 p-3">
                                <strong>Score:</strong> {Math.round((viva.evaluation_score || 0) * 100)}% · {viva.evaluation_notes}
                            </div>
                            {(viva.questions as Array<{ id: string; question: string }>).map((q, i) => {
                                const ans = (viva.answers as Array<{ questionId: string; answer: string }>)?.find(a => a.questionId === q.id);
                                return (
                                    <div key={q.id} className="space-y-1 border-t border-border/40 pt-3">
                                        <p className="text-xs font-semibold text-accent">Q{i + 1}: {q.question}</p>
                                        <p className="text-sm text-muted-foreground">{ans?.answer || '(no answer)'}</p>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Sidebar */}
                <div className="space-y-4">
                    {/* Analytics */}
                    <div className="glass-card p-5 space-y-4">
                        <h3 className="font-semibold text-sm">Integrity Analysis</h3>

                        <div className="space-y-3">
                            <div>
                                <div className="flex justify-between text-xs mb-1">
                                    <span className="text-muted-foreground">Risk Score</span>
                                    <span className={`font-semibold ${riskPct >= 65 ? 'text-danger-500' : riskPct >= 35 ? 'text-warning-500' : 'text-success-500'}`}>
                                        {riskPct}%
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-muted">
                                    <div
                                        className={`h-full rounded-full ${riskPct >= 65 ? 'bg-danger-500' : riskPct >= 35 ? 'bg-warning-500' : 'bg-success-500'}`}
                                        style={{ width: `${riskPct}%` }}
                                    />
                                </div>
                            </div>
                        </div>

                        {behavior && (
                            <div className="space-y-2 pt-2 border-t border-border/40">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Behavior</p>
                                {[
                                    ['Typing Speed', `${behavior.avg_typing_speed?.toFixed(0) || 0} WPM`],
                                    ['Paste Events', behavior.copy_paste_events],
                                    ['Tab Switches', behavior.focus_lost_count],
                                    ['Keystrokes', behavior.keystroke_count],
                                    ['Idle Time', `${behavior.idle_time_seconds}s`],
                                ].map(([label, val]) => (
                                    <div key={String(label)} className="flex justify-between text-xs">
                                        <span className="text-muted-foreground">{label}</span>
                                        <span className="font-mono text-foreground">{val}</span>
                                    </div>
                                ))}
                            </div>
                        )}

                        {similarity && (
                            <div className="space-y-2 pt-2 border-t border-border/40">
                                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Similarity</p>
                                {[
                                    ['Structural', `${Math.round(similarity.structural_similarity_max * 100)}%`],
                                    ['Semantic', `${Math.round(similarity.semantic_similarity_max * 100)}%`],
                                    ['Style Dev.', `${Math.round(similarity.fingerprint_deviation * 100)}%`],
                                ].map(([label, val]) => (
                                    <div key={String(label)} className="flex justify-between text-xs">
                                        <span className="text-muted-foreground">{label}</span>
                                        <span className="font-mono text-foreground">{val}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Grade form */}
                    {submission.status !== 'graded' ? (
                        <form onSubmit={handleGrade} className="glass-card p-5 space-y-4">
                            <div className="flex items-center justify-between">
                                <h3 className="font-semibold text-sm">Grade Submission</h3>
                                <button
                                    type="button"
                                    id="auto-grade-btn"
                                    onClick={() => autoGradeMutation.mutate()}
                                    disabled={autoGradeMutation.isPending}
                                    className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
                                    title="Let AI suggest a grade you can review"
                                >
                                    {autoGradeMutation.isPending
                                        ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                                        : <Sparkles className="h-3.5 w-3.5 text-accent" />}
                                    Auto-Grade
                                </button>
                            </div>

                            {autoGradeMutation.isSuccess && (
                                <div className="rounded-lg bg-accent/10 border border-accent/20 px-3 py-2 text-xs text-accent">
                                    ✨ AI suggestion pre-filled. Review and adjust before submitting.
                                </div>
                            )}
                            {autoGradeMutation.isError && (
                                <div className="rounded-lg bg-danger-500/10 border border-danger-500/20 px-3 py-2 text-xs text-danger-500">
                                    Auto-grade failed: {(autoGradeMutation.error as Error)?.message}
                                </div>
                            )}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Grade (0-100)</label>
                                <input
                                    id="grade-input"
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    value={grade}
                                    onChange={e => setGrade(e.target.value)}
                                    placeholder="85"
                                    required
                                    className="input-base"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Feedback</label>
                                <textarea
                                    id="feedback-input"
                                    value={feedback}
                                    onChange={e => setFeedback(e.target.value)}
                                    rows={4}
                                    placeholder="Write feedback..."
                                    className="input-base resize-none"
                                />
                            </div>
                            <button
                                id="submit-grade-btn"
                                type="submit"
                                disabled={gradeMutation.isPending}
                                className="btn-primary w-full justify-center"
                            >
                                {gradeMutation.isPending ? (
                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                ) : (
                                    <><CheckCircle className="h-4 w-4" /> Submit Grade</>
                                )}
                            </button>
                        </form>
                    ) : (
                        <div className="glass-card p-5 space-y-3">
                            <h3 className="font-semibold text-sm text-success-500 flex items-center gap-2">
                                <CheckCircle className="h-4 w-4" /> Graded
                            </h3>
                            <div className="text-3xl font-bold text-foreground">{submission.grade} / 100</div>
                            {submission.feedback && <p className="text-sm text-muted-foreground">{submission.feedback}</p>}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
