import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery, useMutation } from '@tanstack/react-query';
import { quizService } from '../services/api';
import { motion } from 'framer-motion';
import { CheckCircle, XCircle, Shield, BookOpen, Trophy, AlertTriangle, MessageSquare, Sparkles } from 'lucide-react';

interface Option { id: string; text: string }
interface Question {
    id: string;
    question_text: string;
    options: Option[];
    points: number;
    order_index: number;
}
interface QuizData {
    id: string;
    title: string;
    description: string;
    max_score: number;
    deadline: string | null;
    courses: { title: string } | null;
    questions: Question[];
    error?: string;
}
interface Result {
    correct: number;
    total_questions: number;
    grade: number;
    earned_points: number;
    total_points: number;
    breakdown: Record<string, { correct: boolean; correct_option_id: string }>;
}

export function QuizPage() {
    const { id } = useParams<{ id: string }>();
    const [answers, setAnswers] = useState<Record<string, string>>({});
    const [takerName, setTakerName] = useState('');
    const [result, setResult] = useState<Result | null>(null);
    const [submitted, setSubmitted] = useState(false);
    const [showDoubtChat, setShowDoubtChat] = useState(false);
    const [doubtQuestion, setDoubtQuestion] = useState('');
    const [doubtAnswer, setDoubtAnswer] = useState('');
    const [doubtError, setDoubtError] = useState('');

    const { data: quiz, isLoading, error } = useQuery<QuizData>({
        queryKey: ['public-quiz', id],
        queryFn: () => quizService.getQuiz(id!),
        retry: false,
    });

    const submitMutation = useMutation({
        mutationFn: () => quizService.submit(id!, { answers, name: takerName || 'Anonymous' }),
        onSuccess: (data: Result) => {
            setResult(data);
            setSubmitted(true);
            setShowDoubtChat(false);
            setDoubtQuestion('');
            setDoubtAnswer('');
            setDoubtError('');
        },
    });

    const doubtMutation = useMutation({
        mutationFn: () => quizService.askDoubt(id!, { question: doubtQuestion, answers }),
        onSuccess: (data: { reply: string }) => {
            setDoubtAnswer(data.reply);
            setDoubtError('');
        },
        onError: (err: Error) => {
            setDoubtError(err.message || 'Failed to get AI response.');
        },
    });

    if (isLoading) return (
        <div className="min-h-screen bg-background flex items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
    );

    if (error || quiz?.error) return (
        <div className="min-h-screen bg-background flex items-center justify-center p-6">
            <div className="glass-card p-8 max-w-md text-center space-y-4">
                <AlertTriangle className="h-12 w-12 text-danger-500 mx-auto" />
                <h2 className="text-xl font-bold">Quiz Unavailable</h2>
                <p className="text-muted-foreground">{quiz?.error || 'This quiz could not be loaded.'}</p>
            </div>
        </div>
    );

    const questions = quiz?.questions ?? [];
    const allAnswered = questions.length > 0 && questions.every(q => answers[q.id]);

    // ── Results screen ───────────────────────────────────────────
    if (submitted && result) {
        const passed = result.grade >= 50;
        return (
            <div className="min-h-screen bg-background flex items-center justify-center p-6">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="glass-card p-8 max-w-lg w-full space-y-6 text-center"
                >
                    <div className={`flex h-20 w-20 mx-auto items-center justify-center rounded-full ${passed ? 'bg-success-500/15' : 'bg-danger-500/15'}`}>
                        <Trophy className={`h-10 w-10 ${passed ? 'text-success-500' : 'text-danger-500'}`} />
                    </div>
                    <div>
                        <h2 className="text-3xl font-bold">{result.grade}%</h2>
                        <p className="text-muted-foreground mt-1">
                            {result.correct} out of {result.total_questions} correct
                            · {result.earned_points}/{result.total_points} points
                        </p>
                        <span className={`mt-3 inline-block rounded-full px-4 py-1 text-sm font-semibold ${passed ? 'bg-success-500/15 text-success-500' : 'bg-danger-500/15 text-danger-500'}`}>
                            {passed ? '🎉 Passed' : '❌ Did not pass'}
                        </span>
                    </div>

                    {/* Per-question breakdown */}
                    <div className="space-y-2 text-left">
                        {questions.map((q, i) => {
                            const r = result.breakdown[q.id];
                            return (
                                <div key={q.id} className={`flex items-start gap-3 rounded-lg p-3 ${r?.correct ? 'bg-success-500/10' : 'bg-danger-500/10'}`}>
                                    {r?.correct
                                        ? <CheckCircle className="h-4 w-4 text-success-500 flex-shrink-0 mt-0.5" />
                                        : <XCircle className="h-4 w-4 text-danger-500 flex-shrink-0 mt-0.5" />}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium line-clamp-1">Q{i + 1}. {q.question_text}</p>
                                        {!r?.correct && r?.correct_option_id && (
                                            <p className="text-xs text-muted-foreground mt-0.5">
                                                Correct: {q.options.find(o => o.id === r.correct_option_id)?.text}
                                            </p>
                                        )}
                                    </div>
                                    <span className="text-xs text-muted-foreground flex-shrink-0">
                                        {r?.correct ? `+${q.points}` : '0'} pts
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    <div className="text-left">
                        <button
                            onClick={() => setShowDoubtChat(prev => !prev)}
                            className="btn-secondary w-full justify-center"
                        >
                            <MessageSquare className="h-4 w-4" />
                            {showDoubtChat ? 'Hide AI Doubt Chat' : 'Ask AI Doubt'}
                        </button>

                        {showDoubtChat && (
                            <div className="mt-3 rounded-xl border border-border/60 bg-card/50 p-4 space-y-3">
                                <p className="text-sm text-muted-foreground">
                                    Ask about any question you got wrong, concepts, or how to improve.
                                </p>
                                <textarea
                                    value={doubtQuestion}
                                    onChange={e => setDoubtQuestion(e.target.value)}
                                    placeholder="I got Question 2 wrong. Can you explain the concept in simple terms?"
                                    rows={3}
                                    className="input-base resize-none"
                                />
                                <button
                                    onClick={() => {
                                        setDoubtError('');
                                        setDoubtAnswer('');
                                        doubtMutation.mutate();
                                    }}
                                    disabled={!doubtQuestion.trim() || doubtMutation.isPending}
                                    className="btn-primary"
                                >
                                    {doubtMutation.isPending ? 'Thinking...' : (
                                        <>
                                            <Sparkles className="h-4 w-4" />
                                            Get AI Help
                                        </>
                                    )}
                                </button>

                                {doubtError && (
                                    <p className="text-sm text-danger-500">{doubtError}</p>
                                )}
                                {doubtAnswer && (
                                    <div className="rounded-lg bg-background/70 border border-border/60 p-3">
                                        <p className="text-sm whitespace-pre-wrap leading-relaxed">{doubtAnswer}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <button onClick={() => { setSubmitted(false); setResult(null); setAnswers({}); }}
                        className="btn-secondary w-full">
                        Retake Quiz
                    </button>
                </motion.div>
            </div>
        );
    }

    // ── Quiz form ────────────────────────────────────────────────
    return (
        <div className="min-h-screen bg-background">
            {/* Header */}
            <div className="border-b border-border/60 bg-card/50 backdrop-blur-sm sticky top-0 z-10">
                <div className="max-w-3xl mx-auto px-6 py-4 flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/15">
                        <BookOpen className="h-5 w-5 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <h1 className="font-bold text-foreground truncate">{quiz?.title}</h1>
                        <p className="text-xs text-muted-foreground">{quiz?.courses?.title} · {questions.length} questions</p>
                    </div>
                    <div className="text-right text-sm">
                        <span className="text-muted-foreground">{Object.keys(answers).length}/{questions.length} answered</span>
                    </div>
                </div>
            </div>

            <div className="max-w-3xl mx-auto px-6 py-8 space-y-6">
                {/* Description */}
                {quiz?.description && (
                    <div className="glass-card p-5 space-y-2">
                        <div className="flex items-center gap-2 text-primary">
                            <Shield className="h-4 w-4" />
                            <span className="text-sm font-semibold">Instructions</span>
                        </div>
                        <p className="text-sm text-muted-foreground leading-relaxed">{quiz.description}</p>
                    </div>
                )}

                {/* Name field */}
                <div className="space-y-1">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Your Name (optional)</label>
                    <input
                        id="quiz-taker-name"
                        value={takerName}
                        onChange={e => setTakerName(e.target.value)}
                        placeholder="Enter your name..."
                        className="input-base"
                    />
                </div>

                {questions.length === 0 ? (
                    <div className="glass-card p-12 text-center">
                        <AlertTriangle className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
                        <p className="text-muted-foreground">No questions have been added to this quiz yet.</p>
                    </div>
                ) : (
                    <>
                        {/* Questions */}
                        {questions.map((q, i) => (
                            <motion.div
                                key={q.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }}
                                className="glass-card p-6 space-y-4"
                            >
                                <div className="flex items-start gap-3">
                                    <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg bg-primary/15 text-xs font-bold text-primary">
                                        {i + 1}
                                    </span>
                                    <p className="font-medium text-foreground leading-relaxed">{q.question_text}</p>
                                    <span className="ml-auto text-xs text-muted-foreground flex-shrink-0">{q.points} pt{q.points !== 1 ? 's' : ''}</span>
                                </div>
                                <div className="grid gap-2 ml-10">
                                    {q.options.map((opt) => {
                                        const selected = answers[q.id] === opt.id;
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
                                                    onChange={() => setAnswers(prev => ({ ...prev, [q.id]: opt.id }))}
                                                    className="accent-primary h-4 w-4"
                                                />
                                                <span className="text-sm">{opt.text}</span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </motion.div>
                        ))}

                        {/* Submit */}
                        <div className="flex items-center justify-between pt-2">
                            <p className="text-sm text-muted-foreground">
                                {allAnswered ? '✅ All questions answered' : `${questions.length - Object.keys(answers).length} question(s) remaining`}
                            </p>
                            <button
                                id="submit-quiz-btn"
                                onClick={() => submitMutation.mutate()}
                                disabled={!allAnswered || submitMutation.isPending}
                                className="btn-primary"
                            >
                                {submitMutation.isPending
                                    ? <span className="flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />Submitting...</span>
                                    : 'Submit Quiz'}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
