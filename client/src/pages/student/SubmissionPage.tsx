import { useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { assignmentService, submissionService, mcqService } from '../../services/api';
import { useBehaviorTracker } from '../../hooks/useBehaviorTracker';
import { Send, Clock, Save, Shield, AlertTriangle, CheckCircle, XCircle, Trophy, Star, MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';

interface McqOption { id: string; text: string }
interface McqQuestion { id: string; question_text: string; options: McqOption[]; points: number; order_index: number }

export function SubmissionPage() {
    const { id: assignmentId } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [content, setContent] = useState('');
    const [mcqAnswers, setMcqAnswers] = useState<Record<string, string>>({});
    const [error, setError] = useState('');
    const [mcqResult, setMcqResult] = useState<null | { grade: number; correct: number; total: number; breakdown: Record<string, { correct: boolean; correct_option_id: string }> }>(null);
    const [essayResult, setEssayResult] = useState<null | { grade: number; feedback: string; maxScore: number }>(null);
    const startTime = useRef(Date.now());
    const { getMetrics } = useBehaviorTracker();

    const { data: assignment, isLoading } = useQuery({
        queryKey: ['assignment', assignmentId],
        queryFn: () => assignmentService.get(assignmentId!),
    });

    const isMcq = assignment?.type === 'mcq';

    const { data: questions = [] } = useQuery<McqQuestion[]>({
        queryKey: ['questions', assignmentId],
        queryFn: () => mcqService.listQuestions(assignmentId!),
        enabled: isMcq && !!assignmentId,
    });

    const submitMutation = useMutation({
        mutationFn: (data: Record<string, unknown>) => submissionService.create(data),
        onSuccess: (data) => {
            if (isMcq && data?.grade !== undefined) {
                const qs = questions as McqQuestion[];
                setMcqResult({
                    grade: data.grade,
                    correct: Math.round((data.grade / 100) * qs.length),
                    total: qs.length,
                    breakdown: data.breakdown ?? {},
                });
            } else {
                // For essay/programming — show grade result if already graded, otherwise polling feedback
                setEssayResult({
                    grade: data.grade ?? null,
                    feedback: data.feedback ?? null,
                    maxScore: assignment?.max_score ?? 100,
                });
            }
        },
        onError: (err: Error) => setError(err.message),
    });


    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (isMcq) {
            const qs = questions as McqQuestion[];
            const unanswered = qs.filter(q => !mcqAnswers[q.id]);
            if (unanswered.length > 0) {
                setError(`Please answer all ${unanswered.length} remaining question(s).`);
                return;
            }
        } else {
            if (!content.trim()) {
                setError('Content cannot be empty.');
                return;
            }
        }

        const timeSpent = Math.round((Date.now() - startTime.current) / 1000);
        const behaviorData = getMetrics();

        submitMutation.mutate({
            assignment_id: assignmentId,
            content: isMcq ? JSON.stringify(mcqAnswers) : content,
            mcq_answers: isMcq ? mcqAnswers : undefined,
            time_spent_seconds: timeSpent,
            edit_count: behaviorData.keystrokeCount,
            paste_count: behaviorData.copyPasteEvents,
            tab_switch_count: behaviorData.focusLostCount,
            behavior_data: behaviorData,
        });
    };

    if (isLoading) {
        return (
            <div className="flex justify-center py-24">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }

    // ── MCQ Result screen ────────────────────────────────────────────
    if (mcqResult) {
        const qs = questions as McqQuestion[];
        const passed = mcqResult.grade >= 50;
        return (
            <div className="max-w-3xl space-y-5">
                <div className="page-header">
                    <h1>{assignment?.title}</h1>
                    <p className="text-muted-foreground text-sm">Your submission has been graded</p>
                </div>
                <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="glass-card p-8 text-center space-y-4">
                    <div className={`flex h-16 w-16 mx-auto items-center justify-center rounded-full ${passed ? 'bg-success-500/15' : 'bg-danger-500/15'}`}>
                        <Trophy className={`h-8 w-8 ${passed ? 'text-success-500' : 'text-danger-500'}`} />
                    </div>
                    <div>
                        <h2 className="text-4xl font-bold">{mcqResult.grade}%</h2>
                        <p className="text-muted-foreground mt-1">
                            {mcqResult.correct} / {mcqResult.total} correct
                        </p>
                        <span className={`mt-3 inline-block rounded-full px-4 py-1 text-sm font-semibold ${passed ? 'bg-success-500/15 text-success-500' : 'bg-danger-500/15 text-danger-500'}`}>
                            {passed ? '🎉 Passed' : '❌ Did not pass'}
                        </span>
                    </div>
                </motion.div>

                {/* Per-question breakdown */}
                <div className="space-y-2">
                    {qs.map((q, i) => {
                        const r = mcqResult.breakdown?.[q.id];
                        const isCorrect = r?.correct;
                        return (
                            <div key={q.id} className={`flex items-start gap-3 rounded-xl p-4 ${isCorrect ? 'bg-success-500/10 border border-success-500/20' : 'bg-danger-500/10 border border-danger-500/20'}`}>
                                {isCorrect
                                    ? <CheckCircle className="h-5 w-5 text-success-500 flex-shrink-0 mt-0.5" />
                                    : <XCircle className="h-5 w-5 text-danger-500 flex-shrink-0 mt-0.5" />}
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sm">Q{i + 1}. {q.question_text}</p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                        Your answer: <span className="font-medium">{q.options.find(o => o.id === mcqAnswers[q.id])?.text ?? '—'}</span>
                                    </p>
                                    {!isCorrect && r?.correct_option_id && (
                                        <p className="text-xs text-success-500 mt-0.5">
                                            Correct: <span className="font-medium">{q.options.find(o => o.id === r.correct_option_id)?.text}</span>
                                        </p>
                                    )}
                                </div>
                                <span className="text-xs text-muted-foreground flex-shrink-0">{isCorrect ? `+${q.points}` : '0'} pts</span>
                            </div>
                        );
                    })}
                </div>

                <button onClick={() => navigate('/dashboard')} className="btn-primary w-full">
                    Back to Dashboard
                </button>
            </div>
        );
    }

    // ── Essay/Programming Grade Result screen ─────────────────────────
    if (essayResult) {
        const pct = essayResult.grade !== null ? Math.round((essayResult.grade / essayResult.maxScore) * 100) : null;
        const passed = pct !== null && pct >= 50;
        return (
            <div className="max-w-2xl space-y-5">
                <div className="page-header">
                    <h1>{assignment?.title}</h1>
                    <p className="text-muted-foreground text-sm">Submission received — AI grading in progress</p>
                </div>

                <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="glass-card p-8 text-center space-y-4">
                    <div className={`flex h-16 w-16 mx-auto items-center justify-center rounded-full ${pct !== null ? (passed ? 'bg-success-500/15' : 'bg-danger-500/15') : 'bg-primary/10'}`}>
                        <Trophy className={`h-8 w-8 ${pct !== null ? (passed ? 'text-success-500' : 'text-danger-500') : 'text-primary'}`} />
                    </div>

                    {pct !== null ? (
                        <div>
                            <h2 className="text-5xl font-bold">{pct}<span className="text-2xl text-muted-foreground">%</span></h2>
                            <p className="text-muted-foreground mt-1">{essayResult.grade} / {essayResult.maxScore} points</p>
                            <span className={`mt-3 inline-block rounded-full px-4 py-1 text-sm font-semibold ${passed ? 'bg-success-500/15 text-success-500' : 'bg-danger-500/15 text-danger-500'}`}>
                                {passed ? '🎉 Passed' : '❌ Needs improvement'}
                            </span>
                            {/* Grade bar */}
                            <div className="mt-4 h-2 rounded-full bg-muted/40 overflow-hidden">
                                <motion.div
                                    initial={{ width: 0 }}
                                    animate={{ width: `${pct}%` }}
                                    transition={{ delay: 0.3, duration: 0.8, ease: 'easeOut' }}
                                    className={`h-full rounded-full ${passed ? 'bg-success-500' : 'bg-danger-500'}`}
                                />
                            </div>
                        </div>
                    ) : (
                        <div>
                            <h2 className="text-xl font-semibold">Submitted!</h2>
                            <p className="text-muted-foreground mt-1 text-sm">Your grade will appear on the dashboard shortly.</p>
                        </div>
                    )}
                </motion.div>

                {essayResult.feedback && (
                    <div className="glass-card p-5 space-y-2">
                        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                            <MessageSquare className="h-4 w-4" /> AI Feedback
                        </h3>
                        <p className="text-sm leading-relaxed">{essayResult.feedback.replace('[AI] ', '').replace('[AI Draft] ', '')}</p>
                    </div>
                )}

                <div className="flex gap-3">
                    <button onClick={() => navigate('/dashboard')} className="btn-secondary flex-1">Dashboard</button>
                    <button onClick={() => navigate(`/viva/${assignmentId}`)} className="btn-primary flex-1">
                        <Star className="h-4 w-4" /> View AI Chat
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl space-y-6">
            <div className="page-header">
                <h1>{assignment?.title || 'Submit Assignment'}</h1>
                <p className="text-muted-foreground text-sm">
                    {assignment?.courses?.title} · {assignment?.type}
                    {assignment?.deadline && ` · Due ${new Date(assignment.deadline).toLocaleDateString()}`}
                </p>
            </div>

            {/* Integrity notice */}
            <div className="flex items-start gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4">
                <Shield className="h-5 w-5 text-primary flex-shrink-0 mt-0.5" />
                <p className="text-sm text-muted-foreground">
                    <span className="text-foreground font-medium">Behavioral tracking is active.</span> This session collects
                    typing patterns, paste events, and focus data as part of academic integrity verification.
                </p>
            </div>

            {assignment?.description && (
                <div className="glass-card p-6 space-y-2">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Instructions</h3>
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{assignment.description}</p>
                </div>
            )}

            {/* ── Instructor AI Questions ── */}
            {Array.isArray(assignment?.viva_questions) && assignment.viva_questions.length > 0 && (
                <div className="glass-card p-6 space-y-4">
                    <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20">
                            <span className="text-primary text-xs font-bold">?</span>
                        </span>
                        Review Questions
                        <span className="text-xs font-normal text-muted-foreground/60 ml-1">— Address these in your submission</span>
                    </h3>
                    <ol className="space-y-3">
                        {(assignment.viva_questions as { id: string; text: string }[]).map((q, idx) => (
                            <li key={q.id} className="flex items-start gap-3 rounded-xl bg-primary/5 border border-primary/10 px-4 py-3">
                                <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                                    {idx + 1}
                                </span>
                                <p className="text-sm leading-relaxed">{q.text}</p>
                            </li>
                        ))}
                    </ol>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                    <div className="flex items-center gap-2 rounded-xl bg-destructive/10 border border-destructive/30 px-4 py-3 text-sm text-destructive">
                        <AlertTriangle className="h-4 w-4" />
                        {error}
                    </div>
                )}

                {/* ── MCQ questions ── */}
                {isMcq ? (
                    <div className="space-y-4">
                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Answer all {(questions as McqQuestion[]).length} questions
                            <span className="ml-2 normal-case font-normal">
                                ({Object.keys(mcqAnswers).length} / {(questions as McqQuestion[]).length} answered)
                            </span>
                        </p>
                        {(questions as McqQuestion[]).map((q, i) => (
                            <motion.div
                                key={q.id}
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.04 }}
                                className="glass-card p-5 space-y-3"
                            >
                                <div className="flex items-start gap-3">
                                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-xs font-bold text-primary">
                                        {i + 1}
                                    </span>
                                    <p className="font-medium leading-relaxed">{q.question_text}</p>
                                    <span className="ml-auto text-xs text-muted-foreground flex-shrink-0">{q.points} pt{q.points !== 1 ? 's' : ''}</span>
                                </div>
                                <div className="grid gap-2 ml-10">
                                    {q.options.map(opt => {
                                        const selected = mcqAnswers[q.id] === opt.id;
                                        return (
                                            <label
                                                key={opt.id}
                                                className={`flex items-center gap-3 rounded-xl border p-3 cursor-pointer transition-all ${selected
                                                    ? 'border-primary bg-primary/10 text-foreground'
                                                    : 'border-border/60 bg-card/40 hover:border-primary/40 hover:bg-primary/5 text-muted-foreground'
                                                    }`}
                                            >
                                                <input
                                                    type="radio"
                                                    name={`q-${q.id}`}
                                                    value={opt.id}
                                                    checked={selected}
                                                    onChange={() => setMcqAnswers(prev => ({ ...prev, [q.id]: opt.id }))}
                                                    className="accent-primary h-4 w-4"
                                                />
                                                <span className="text-sm">{opt.text}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </motion.div>
                        ))}
                    </div>
                ) : (
                    /* ── Text / Code answer ── */
                    <div className="space-y-2">
                        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            {assignment?.type === 'programming' ? 'Your Code' : 'Your Answer'}
                        </label>
                        <textarea
                            id="submission-content"
                            value={content}
                            onChange={e => setContent(e.target.value)}
                            placeholder={
                                assignment?.type === 'programming'
                                    ? '// Write your code here...\nfunction solution() {\n  \n}'
                                    : 'Write your answer here...'
                            }
                            rows={20}
                            className={`input-base resize-none ${assignment?.type === 'programming' ? 'mono' : ''}`}
                        />
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span>{content.split(/\s+/).filter(Boolean).length} words</span>
                            <div className="flex items-center gap-1.5">
                                <Clock className="h-3.5 w-3.5" />
                                Tracking active
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-3 justify-end">
                    {!isMcq && (
                        <button
                            type="button"
                            onClick={() => submissionService.saveVersion('draft', content)}
                            className="btn-secondary"
                        >
                            <Save className="h-4 w-4" />
                            Save Draft
                        </button>
                    )}
                    <button
                        id="submit-assignment-btn"
                        type="submit"
                        disabled={submitMutation.isPending}
                        className="btn-primary"
                    >
                        {submitMutation.isPending ? (
                            <span className="flex items-center gap-2">
                                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                Submitting...
                            </span>
                        ) : (
                            <>
                                <Send className="h-4 w-4" />
                                Submit Assignment
                            </>
                        )}
                    </button>
                </div>
            </form>
        </div>
    );
}
