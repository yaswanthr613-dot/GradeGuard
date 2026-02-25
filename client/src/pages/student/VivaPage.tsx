import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { vivaService } from '../../services/api';
import { Mic, CheckCircle, AlertTriangle, ChevronRight, Send } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

export function VivaPage() {
    const { submissionId } = useParams<{ submissionId: string }>();
    const navigate = useNavigate();
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [currentQ, setCurrentQ] = useState(0);
    const [submitted, setSubmitted] = useState(false);
    const [score, setScore] = useState<number | null>(null);

    const { data: vivaSession, isLoading } = useQuery({
        queryKey: ['viva', submissionId],
        queryFn: () => vivaService.getBySubmission(submissionId!),
    });

    const submitMutation = useMutation({
        mutationFn: ({ sessionId, formattedAnswers }: { sessionId: string; formattedAnswers: unknown[] }) =>
            vivaService.submitAnswers(sessionId, formattedAnswers),
        onSuccess: (data) => {
            setScore(data.score);
            setSubmitted(true);
        },
    });

    const handleSubmit = () => {
        if (!vivaSession) return;
        const formattedAnswers = (vivaSession.questions as Array<{ id: string }>).map(q => ({
            questionId: q.id,
            answer: answers[q.id] || '',
        }));
        submitMutation.mutate({ sessionId: vivaSession.id, formattedAnswers });
    };

    if (isLoading) {
        return (
            <div className="flex justify-center items-center py-24">
                <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
        );
    }

    if (!vivaSession) {
        return (
            <div className="flex flex-col items-center justify-center py-20 gap-4">
                <AlertTriangle className="h-12 w-12 text-muted-foreground/30" />
                <p className="text-muted-foreground">Viva session not found.</p>
            </div>
        );
    }

    const questions = vivaSession.questions as Array<{ id: string; question: string; context: string }>;

    if (submitted) {
        const percentage = (score || 0) * 100;
        return (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="max-w-xl mx-auto">
                <div className="glass-card p-8 space-y-6 text-center">
                    <div className="flex h-20 w-20 mx-auto items-center justify-center rounded-2xl bg-success-500/15">
                        <CheckCircle className="h-10 w-10 text-success-500" />
                    </div>
                    <div>
                        <h2 className="text-xl font-bold">Viva Complete!</h2>
                        <p className="text-muted-foreground text-sm mt-2">Your responses have been evaluated.</p>
                    </div>
                    <div className="rounded-xl bg-muted/50 p-6">
                        <div className={`text-5xl font-bold ${percentage >= 70 ? 'text-success-500' : percentage >= 40 ? 'text-warning-500' : 'text-danger-500'}`}>
                            {percentage.toFixed(0)}%
                        </div>
                        <p className="text-muted-foreground text-sm mt-2">Understanding Score</p>
                    </div>
                    <button onClick={() => navigate('/dashboard')} className="btn-primary w-full justify-center">
                        Back to Dashboard
                    </button>
                </div>
            </motion.div>
        );
    }

    const question = questions[currentQ];

    return (
        <div className="max-w-2xl space-y-6">
            <div className="page-header">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-warning-500/15">
                        <Mic className="h-5 w-5 text-warning-500" />
                    </div>
                    <div>
                        <h1>Integrity Verification</h1>
                        <p>Answer these questions to verify your understanding of the submission.</p>
                    </div>
                </div>
            </div>

            {/* Progress */}
            <div className="space-y-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Question {currentQ + 1} of {questions.length}</span>
                    <span>{Math.round(((currentQ) / questions.length) * 100)}% complete</span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div
                        className="h-full bg-primary rounded-full transition-all duration-500"
                        style={{ width: `${(currentQ / questions.length) * 100}%` }}
                    />
                </div>
            </div>

            <AnimatePresence mode="wait">
                <motion.div
                    key={currentQ}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                    transition={{ duration: 0.2 }}
                    className="glass-card p-6 space-y-5"
                >
                    <div className="space-y-2">
                        <span className="text-xs font-semibold text-primary uppercase tracking-wider">
                            Question {currentQ + 1}
                        </span>
                        <h3 className="text-base font-semibold text-foreground leading-relaxed">{question.question}</h3>
                    </div>

                    <textarea
                        id={`viva-answer-${currentQ}`}
                        value={answers[question.id] || ''}
                        onChange={e => setAnswers(prev => ({ ...prev, [question.id]: e.target.value }))}
                        placeholder="Type your answer here..."
                        rows={6}
                        className="input-base resize-none"
                    />

                    <div className="flex gap-3 justify-end">
                        {currentQ < questions.length - 1 ? (
                            <button
                                onClick={() => setCurrentQ(q => q + 1)}
                                disabled={!answers[question.id]?.trim()}
                                className="btn-primary disabled:opacity-50"
                            >
                                Next <ChevronRight className="h-4 w-4" />
                            </button>
                        ) : (
                            <button
                                id="submit-viva-btn"
                                onClick={handleSubmit}
                                disabled={!answers[question.id]?.trim() || submitMutation.isPending}
                                className="btn-primary disabled:opacity-50"
                            >
                                {submitMutation.isPending ? (
                                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                ) : (
                                    <>
                                        <Send className="h-4 w-4" />
                                        Submit Viva
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                </motion.div>
            </AnimatePresence>

            {/* Follow-up problem */}
            {vivaSession.follow_up_problem && (
                <div className="glass-card p-5 border-l-4 border-accent">
                    <h4 className="text-sm font-semibold text-accent mb-2">📋 Follow-up Problem</h4>
                    <p className="text-sm text-muted-foreground">{(vivaSession.follow_up_problem as { prompt: string }).prompt}</p>
                </div>
            )}
        </div>
    );
}
