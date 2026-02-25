import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { assignmentService, courseService, mcqService } from '../../services/api';
import { Link } from 'react-router-dom';
import { Plus, BarChart3, BookOpen, Code, FileText, List, Trash2, Send, ChevronDown, Cpu, FlaskConical, Calculator, Zap, Pencil, Search, HelpCircle, Link2, CheckCircle, X, MessageSquare } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

const typeIcons = { essay: FileText, programming: Code, mcq: List };

const FIELD_META: Record<string, { icon: React.ElementType; color: string }> = {
    'Computer Science': { icon: Cpu, color: 'text-blue-400' },
    'Mathematics': { icon: Calculator, color: 'text-purple-400' },
    'Physics': { icon: Zap, color: 'text-yellow-400' },
    'Chemistry': { icon: FlaskConical, color: 'text-green-400' },
    'Electrical Engineering': { icon: Zap, color: 'text-orange-400' },
    'Humanities': { icon: Pencil, color: 'text-pink-400' },
    'Research': { icon: Search, color: 'text-teal-400' },
};

const COURSE_FIELDS: Record<string, string> = {
    'Data Structures & Algorithms': 'Computer Science',
    'Web Development': 'Computer Science',
    'Machine Learning': 'Computer Science',
    'Database Systems': 'Computer Science',
    'Linear Algebra': 'Mathematics',
    'Calculus & Analysis': 'Mathematics',
    'Probability & Statistics': 'Mathematics',
    'Physics: Mechanics & Waves': 'Physics',
    'Introduction to Chemistry': 'Chemistry',
    'Digital Circuit Design': 'Electrical Engineering',
    'Technical Writing & Communication': 'Humanities',
    'Research Methods': 'Research',
};

const DEFAULT_FORM = {
    title: '',
    description: '',
    type: 'essay' as 'essay' | 'programming' | 'mcq',
    course_id: '',
    deadline: '',
    programming_language: '',
    max_score: 100,
    risk_threshold: 0.65,
    viva_questions: [] as { id: string; text: string }[],
    model_answer: '',
};

export function InstructorAssignments() {
    const qc = useQueryClient();
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(DEFAULT_FORM);
    const [newQuestion, setNewQuestion] = useState('');
    const [expandedMcq, setExpandedMcq] = useState<string | null>(null);
    const [expandedAiChat, setExpandedAiChat] = useState<string | null>(null);
    const [selectedCourseFilter, setSelectedCourseFilter] = useState<string>('all');

    const { data: assignments = [], isLoading } = useQuery({
        queryKey: ['instructor-assignments'],
        queryFn: assignmentService.list,
    });

    const { data: courses = [] } = useQuery({
        queryKey: ['instructor-courses'],
        queryFn: courseService.list,
    });

    // Group courses by field for organised dropdown
    const groupedCourses = useMemo(() => {
        const groups: Record<string, { id: string; title: string; description: string }[]> = {};
        (courses as { id: string; title: string; description: string }[]).forEach(c => {
            const field = COURSE_FIELDS[c.title] ?? 'Other';
            if (!groups[field]) groups[field] = [];
            groups[field].push(c);
        });
        return groups;
    }, [courses]);

    const createMutation = useMutation({
        mutationFn: assignmentService.create,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['instructor-assignments'] });
            setShowForm(false);
            setForm(DEFAULT_FORM);
        },
    });

    const publishMutation = useMutation({
        mutationFn: assignmentService.publish,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['instructor-assignments'] }),
    });

    const deleteMutation = useMutation({
        mutationFn: assignmentService.delete,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['instructor-assignments'] }),
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        createMutation.mutate(form);
    };

    const addQuestion = () => {
        const text = newQuestion.trim();
        if (!text) return;
        setForm(f => ({
            ...f,
            viva_questions: [...f.viva_questions, { id: crypto.randomUUID(), text }],
        }));
        setNewQuestion('');
    };

    const removeQuestion = (id: string) => {
        setForm(f => ({ ...f, viva_questions: f.viva_questions.filter(q => q.id !== id) }));
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="page-header mb-0">
                    <h1>Assignments</h1>
                    <p>Create and manage assignments for your courses.</p>
                </div>
                <div className="flex items-center gap-3">
                    <select
                        value={selectedCourseFilter}
                        onChange={(e) => setSelectedCourseFilter(e.target.value)}
                        className="input-base py-1.5 text-sm w-48"
                    >
                        <option value="all">All Courses</option>
                        {Object.entries(groupedCourses).map(([field, fieldCourses]) => (
                            <optgroup key={field} label={`── ${field}`}>
                                {fieldCourses.map(c => (
                                    <option key={c.id} value={c.id}>{c.title}</option>
                                ))}
                            </optgroup>
                        ))}
                    </select>

                    <button onClick={() => setShowForm(!showForm)} className="btn-primary">
                        <Plus className="h-4 w-4" />
                        New Assignment
                    </button>
                </div>
            </div>

            {/* Create form */}
            <AnimatePresence>
                {showForm && (
                    <motion.form
                        onSubmit={handleSubmit}
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="glass-card p-6 space-y-4 overflow-hidden"
                    >
                        <h3 className="font-semibold">Create New Assignment</h3>
                        <div className="grid grid-cols-2 gap-4">
                            {/* Title */}
                            <div className="col-span-2 space-y-1">
                                <label className="text-xs text-muted-foreground">Title</label>
                                <input
                                    id="assignment-title"
                                    value={form.title}
                                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                                    placeholder="e.g. Binary Search Implementation"
                                    required
                                    className="input-base"
                                />
                            </div>

                            {/* Course dropdown – grouped by field */}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Course</label>
                                <div className="relative">
                                    <select
                                        id="assignment-course"
                                        value={form.course_id}
                                        onChange={e => setForm(f => ({ ...f, course_id: e.target.value }))}
                                        required
                                        className="input-base appearance-none pr-8"
                                    >
                                        <option value="">Select a course…</option>
                                        {Object.entries(groupedCourses).map(([field, fieldCourses]) => (
                                            <optgroup key={field} label={`── ${field}`}>
                                                {fieldCourses.map(c => (
                                                    <option key={c.id} value={c.id}>{c.title}</option>
                                                ))}
                                            </optgroup>
                                        ))}
                                    </select>
                                    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                                </div>
                                {/* Field badge for the selected course */}
                                {form.course_id && (() => {
                                    const selected = (courses as { id: string; title: string }[]).find(c => c.id === form.course_id);
                                    const field = selected ? (COURSE_FIELDS[selected.title] ?? 'Other') : null;
                                    const meta = field ? FIELD_META[field] : null;
                                    const FieldIcon = meta?.icon;
                                    return field ? (
                                        <div className={`flex items-center gap-1.5 text-xs mt-1 ${meta?.color ?? 'text-muted-foreground'}`}>
                                            {FieldIcon && <FieldIcon className="h-3.5 w-3.5" />}
                                            <span>{field}</span>
                                        </div>
                                    ) : null;
                                })()}
                            </div>


                            {/* Deadline */}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Deadline</label>
                                <input
                                    id="assignment-deadline"
                                    type="datetime-local"
                                    value={form.deadline}
                                    onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
                                    className="input-base"
                                />
                            </div>

                            {/* Type */}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Type</label>
                                <select
                                    id="assignment-type"
                                    value={form.type}
                                    onChange={e => setForm(f => ({ ...f, type: e.target.value as typeof form.type }))}
                                    className="input-base"
                                >
                                    <option value="essay">Essay</option>
                                    <option value="programming">Programming</option>
                                    <option value="mcq">MCQ</option>
                                </select>
                            </div>

                            {/* Max Score */}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Max Score</label>
                                <input
                                    id="assignment-max-score"
                                    type="number"
                                    min={1}
                                    max={1000}
                                    value={form.max_score}
                                    onChange={e => setForm(f => ({ ...f, max_score: Number(e.target.value) }))}
                                    className="input-base"
                                />
                            </div>

                            {/* Risk threshold */}
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">
                                    Risk Threshold <span className="opacity-60">({Math.round(form.risk_threshold * 100)}%)</span>
                                </label>
                                <input
                                    id="assignment-risk"
                                    type="range"
                                    min={0.1}
                                    max={0.95}
                                    step={0.05}
                                    value={form.risk_threshold}
                                    onChange={e => setForm(f => ({ ...f, risk_threshold: Number(e.target.value) }))}
                                    className="w-full"
                                />
                            </div>

                            {/* Programming language (conditional) */}
                            {form.type === 'programming' && (
                                <div className="space-y-1">
                                    <label className="text-xs text-muted-foreground">Language</label>
                                    <input
                                        id="assignment-lang"
                                        value={form.programming_language}
                                        onChange={e => setForm(f => ({ ...f, programming_language: e.target.value }))}
                                        placeholder="javascript, python…"
                                        className="input-base"
                                    />
                                </div>
                            )}

                            {/* Description */}
                            <div className="col-span-2 space-y-1">
                                <label className="text-xs text-muted-foreground">Description / Prompt</label>
                                <textarea
                                    id="assignment-desc"
                                    value={form.description}
                                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                                    rows={4}
                                    placeholder="Assignment instructions…"
                                    className="input-base resize-none"
                                />
                            </div>

                            {/* Model / Expected Answer */}
                            <div className="col-span-2 space-y-1">
                                <label className="text-xs text-muted-foreground flex items-center gap-1">
                                    <CheckCircle className="h-3.5 w-3.5 text-success-500" />
                                    Predefined / Expected Answer
                                    <span className="opacity-50 ml-1">(optional — AI uses this to grade student submissions)</span>
                                </label>
                                <textarea
                                    id="assignment-model-answer"
                                    value={form.model_answer}
                                    onChange={e => setForm(f => ({ ...f, model_answer: e.target.value }))}
                                    rows={5}
                                    placeholder="Paste the ideal solution or key points the student answer should include…"
                                    className="input-base resize-none font-mono text-sm"
                                />
                            </div>
                            {/* AI Viva Questions Builder */}
                            <div className="col-span-2 space-y-2">
                                <label className="text-xs text-muted-foreground flex items-center gap-1">
                                    <MessageSquare className="h-3.5 w-3.5" />
                                    AI Chat Questions <span className="opacity-50">(optional – students will be asked these during submission)</span>
                                </label>

                                {/* Existing questions list */}
                                {form.viva_questions.length > 0 && (
                                    <div className="space-y-2">
                                        {form.viva_questions.map((q, idx) => (
                                            <div key={q.id} className="flex items-start gap-2 bg-muted/30 rounded-lg px-3 py-2">
                                                <span className="text-xs text-muted-foreground mt-0.5 w-5 shrink-0">{idx + 1}.</span>
                                                <span className="flex-1 text-sm">{q.text}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => removeQuestion(q.id)}
                                                    className="text-muted-foreground hover:text-destructive transition-colors shrink-0"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Add question input */}
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={newQuestion}
                                        onChange={e => setNewQuestion(e.target.value)}
                                        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addQuestion(); } }}
                                        placeholder="Type a question and press Enter or click Add…"
                                        className="input-base flex-1 text-sm"
                                    />
                                    <button
                                        type="button"
                                        onClick={addQuestion}
                                        disabled={!newQuestion.trim()}
                                        className="btn-secondary text-sm px-3 py-1.5 disabled:opacity-40"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add
                                    </button>
                                </div>
                            </div>
                        </div>

                        {createMutation.isError && (
                            <p className="text-xs text-danger-500">
                                {(createMutation.error as Error)?.message ?? 'Failed to create assignment.'}
                            </p>
                        )}

                        <div className="flex gap-3 justify-end">
                            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
                            <button
                                id="create-assignment-btn"
                                type="submit"
                                disabled={createMutation.isPending}
                                className="btn-primary"
                            >
                                {createMutation.isPending
                                    ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                    : <><Plus className="h-4 w-4" />Create</>}
                            </button>
                        </div>
                    </motion.form>
                )}
            </AnimatePresence>

            {/* Assignments list */}
            {isLoading ? (
                <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
                <div className="grid gap-4">
                    {(assignments as {
                        id: string; title: string; course_id: string; type: 'essay' | 'programming' | 'mcq';
                        is_published: boolean; deadline: string; description: string;
                        viva_questions?: { id: string; text: string }[];
                    }[])
                        .filter(a => selectedCourseFilter === 'all' || a.course_id === selectedCourseFilter)
                        .map((a, i) => {
                            const Icon = typeIcons[a.type] || BookOpen;
                            const isMcqOpen = expandedMcq === a.id;
                            const isAiChatOpen = expandedAiChat === a.id;
                            return (
                                <motion.div key={a.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="glass-card p-5 flex flex-col gap-3">
                                    <div className="flex items-start gap-4">
                                        <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${a.is_published ? 'bg-success-500/15' : 'bg-muted'}`}>
                                            <Icon className={`h-5 w-5 ${a.is_published ? 'text-success-500' : 'text-muted-foreground'}`} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="font-semibold">{a.title}</h3>
                                                <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${a.is_published ? 'bg-success-500/15 text-success-500' : 'bg-muted text-muted-foreground'}`}>
                                                    {a.is_published ? 'Published' : 'Draft'}
                                                </span>
                                                <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground capitalize">{a.type}</span>
                                            </div>
                                            {a.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-1">{a.description}</p>}
                                            {a.deadline && <p className="text-xs text-muted-foreground mt-1">Due {new Date(a.deadline).toLocaleDateString()}</p>}
                                        </div>
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            {a.type === 'mcq' && (
                                                <>
                                                    <button
                                                        onClick={() => {
                                                            setExpandedMcq(isMcqOpen ? null : a.id);
                                                            setExpandedAiChat(null);
                                                        }}
                                                        className={`btn-secondary text-xs px-3 py-1.5 ${isMcqOpen ? 'border-primary text-primary' : ''}`}
                                                    >
                                                        <HelpCircle className="h-3.5 w-3.5" />
                                                        {isMcqOpen ? 'Hide MCQ Qs' : 'MCQ Qs'}
                                                    </button>
                                                    {a.is_published && (
                                                        <button
                                                            onClick={() => {
                                                                const url = `${window.location.origin}/quiz/${a.id}`;
                                                                navigator.clipboard.writeText(url).catch(() => { });
                                                                alert(`Quiz URL copied!\n${url}`);
                                                            }}
                                                            className="btn-secondary text-xs px-3 py-1.5"
                                                            title="Copy shareable quiz link"
                                                        >
                                                            <Link2 className="h-3.5 w-3.5" /> Share
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                            <button
                                                onClick={() => {
                                                    setExpandedAiChat(isAiChatOpen ? null : a.id);
                                                    setExpandedMcq(null);
                                                }}
                                                className={`btn-secondary text-xs px-3 py-1.5 ${isAiChatOpen ? 'border-primary text-primary' : ''}`}
                                                title="Add Custom AI Chat Questions"
                                            >
                                                <MessageSquare className="h-3.5 w-3.5" />
                                                {isAiChatOpen ? 'Hide AI Chat Qs' : 'AI Chat Qs'}
                                            </button>
                                            <Link to={`/instructor/assignments/${a.id}/risk`} className="btn-secondary text-xs px-3 py-1.5">
                                                <BarChart3 className="h-3.5 w-3.5" /> Risk
                                            </Link>
                                            {!a.is_published && (
                                                <button onClick={() => publishMutation.mutate(a.id)} disabled={publishMutation.isPending} className="btn-primary text-xs px-3 py-1.5">
                                                    <Send className="h-3.5 w-3.5" /> Publish
                                                </button>
                                            )}
                                            <button onClick={() => deleteMutation.mutate(a.id)} className="p-2 rounded-lg hover:bg-destructive/10 hover:text-destructive transition-colors text-muted-foreground">
                                                <Trash2 className="h-4 w-4" />
                                            </button>
                                        </div>
                                    </div>
                                    {/* Question Builders */}
                                    {a.type === 'mcq' && isMcqOpen && <QuestionBuilder assignmentId={a.id} />}
                                    {isAiChatOpen && <AiChatQuestionBuilder assignment={a} />}
                                </motion.div>
                            );
                        })}
                    {(assignments as { course_id: string }[]).filter(a => selectedCourseFilter === 'all' || a.course_id === selectedCourseFilter).length === 0 && (
                        <div className="text-center py-16 text-muted-foreground">
                            <BookOpen className="h-10 w-10 mx-auto mb-3 opacity-40" />
                            <p>No assignments found. {selectedCourseFilter !== 'all' ? 'Try a different course filter.' : 'Create your first one above.'}</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ── Inline Question Builder ───────────────────────────────────────────────────
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

function QuestionBuilder({ assignmentId }: { assignmentId: string }) {
    const qc = useQueryClient();
    const [form, setForm] = useState({
        question_text: '',
        options: [
            { id: 'a', text: '' },
            { id: 'b', text: '' },
            { id: 'c', text: '' },
            { id: 'd', text: '' },
        ],
        correct_option_id: '',
        points: 1,
    });
    const [saved, setSaved] = useState(false);

    const { data: questions = [] } = useQuery({
        queryKey: ['questions', assignmentId],
        queryFn: () => mcqService.listQuestions(assignmentId),
    });

    const addMutation = useMutation({
        mutationFn: () => mcqService.createQuestion(assignmentId, {
            question_text: form.question_text,
            options: form.options,
            correct_option_id: form.correct_option_id,
            points: form.points,
        }),
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['questions', assignmentId] });
            setForm({ question_text: '', options: [{ id: 'a', text: '' }, { id: 'b', text: '' }, { id: 'c', text: '' }, { id: 'd', text: '' }], correct_option_id: '', points: 1 });
            setSaved(true);
            setTimeout(() => setSaved(false), 2000);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: (qid: string) => mcqService.deleteQuestion(assignmentId, qid),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['questions', assignmentId] }),
    });

    const updateOption = (idx: number, text: string) => {
        setForm(f => ({ ...f, options: f.options.map((o, i) => i === idx ? { ...o, text } : o) }));
    };

    const canAdd = form.question_text.trim() && form.options.every(o => o.text.trim()) && form.correct_option_id;

    return (
        <div className="glass-card mt-3 p-5 space-y-5 border-primary/20">
            <h4 className="font-semibold text-sm flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-primary" />
                Question Bank
                <span className="ml-auto text-xs text-muted-foreground font-normal">{(questions as unknown[]).length} question(s)</span>
            </h4>

            {/* Existing questions */}
            {(questions as { id: string; question_text: string; options: { id: string; text: string }[]; correct_option_id: string; points: number }[]).map((q, i) => (
                <div key={q.id} className="flex items-start gap-3 rounded-lg bg-muted/30 px-3 py-2">
                    <span className="text-xs font-bold text-primary flex-shrink-0 mt-0.5">Q{i + 1}</span>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium line-clamp-1">{q.question_text}</p>
                        <div className="flex gap-1 mt-1 flex-wrap">
                            {q.options.map(o => (
                                <span key={o.id} className={`text-xs px-1.5 py-0.5 rounded ${o.id === q.correct_option_id ? 'bg-success-500/20 text-success-500' : 'bg-muted text-muted-foreground'
                                    }`}>{o.text}</span>
                            ))}
                        </div>
                    </div>
                    <button onClick={() => deleteMutation.mutate(q.id)} className="p-1 hover:text-danger-500 text-muted-foreground flex-shrink-0">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ))}

            {/* Add question form */}
            <div className="space-y-3 pt-1 border-t border-border/60">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Add Question</p>
                <textarea
                    value={form.question_text}
                    onChange={e => setForm(f => ({ ...f, question_text: e.target.value }))}
                    placeholder="Enter question text..."
                    rows={2}
                    className="input-base resize-none text-sm"
                />
                <div className="grid grid-cols-2 gap-2">
                    {form.options.map((opt, i) => (
                        <div key={opt.id} className="flex items-center gap-2">
                            <span className="text-xs font-bold text-muted-foreground w-4">{OPTION_LABELS[i]}</span>
                            <input
                                value={opt.text}
                                onChange={e => updateOption(i, e.target.value)}
                                placeholder={`Option ${OPTION_LABELS[i]}`}
                                className="input-base text-sm flex-1"
                            />
                        </div>
                    ))}
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex-1 space-y-1">
                        <label className="text-xs text-muted-foreground">Correct Answer</label>
                        <select
                            value={form.correct_option_id}
                            onChange={e => setForm(f => ({ ...f, correct_option_id: e.target.value }))}
                            className="input-base text-sm"
                        >
                            <option value="">Select correct…</option>
                            {form.options.map((o, i) => (
                                <option key={o.id} value={o.id}>{OPTION_LABELS[i]}: {o.text || '(empty)'}</option>
                            ))}
                        </select>
                    </div>
                    <div className="w-20 space-y-1">
                        <label className="text-xs text-muted-foreground">Points</label>
                        <input
                            type="number" min={1} max={100}
                            value={form.points}
                            onChange={e => setForm(f => ({ ...f, points: Number(e.target.value) }))}
                            className="input-base text-sm"
                        />
                    </div>
                </div>
                <button
                    onClick={() => addMutation.mutate()}
                    disabled={!canAdd || addMutation.isPending}
                    className="btn-primary text-sm w-full"
                >
                    {saved ? <><CheckCircle className="h-4 w-4" /> Saved!</> : <><Plus className="h-4 w-4" /> Add Question</>}
                </button>
            </div>
        </div>
    );
}

// ── Inline AI Chat Question Builder ───────────────────────────────────────────
function AiChatQuestionBuilder({ assignment }: { assignment: any }) {
    const qc = useQueryClient();
    const [questionText, setQuestionText] = useState('');

    const updateMutation = useMutation({
        mutationFn: (updates: any) => assignmentService.update(assignment.id, updates),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['instructor-assignments'] }),
    });

    const questions = Array.isArray(assignment.viva_questions) ? assignment.viva_questions : [];

    const handleAdd = () => {
        if (!questionText.trim()) return;
        const newQuestions = [...questions, { id: crypto.randomUUID(), question: questionText.trim() }];
        updateMutation.mutate({ viva_questions: newQuestions });
        setQuestionText('');
    };

    const handleDelete = (id: string) => {
        const newQuestions = questions.filter((q: any) => q.id !== id);
        updateMutation.mutate({ viva_questions: newQuestions });
    };

    return (
        <div className="glass-card mt-3 p-5 space-y-5 border-accent/20">
            <div className="space-y-1">
                <h4 className="font-semibold text-sm flex items-center gap-2">
                    <MessageSquare className="h-4 w-4 text-accent" />
                    Custom AI Chat Questions
                    <span className="ml-auto text-xs text-muted-foreground font-normal">{questions.length} question(s)</span>
                </h4>
                <p className="text-xs text-muted-foreground">
                    Define specific questions you want the AI to ask students during the verification interview.
                    If empty, the AI will generate questions automatically based on the submission.
                </p>
            </div>

            {/* Existing questions */}
            {questions.map((q: any, i: number) => (
                <div key={q.id} className="flex items-start gap-3 rounded-lg bg-muted/30 px-3 py-2">
                    <span className="text-xs font-bold text-accent flex-shrink-0 mt-0.5">Q{i + 1}</span>
                    <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium">{q.text || q.question}</p>
                    </div>
                    <button onClick={() => handleDelete(q.id)} className="p-1 hover:text-danger-500 text-muted-foreground flex-shrink-0">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ))}

            {/* Add question form */}
            <div className="space-y-3 pt-1 border-t border-border/60">
                <textarea
                    value={questionText}
                    onChange={e => setQuestionText(e.target.value)}
                    placeholder="Enter verification question (e.g., 'Explain Big-O complexity of your solution')"
                    rows={2}
                    className="input-base resize-none text-sm"
                />
                <button
                    onClick={handleAdd}
                    disabled={!questionText.trim() || updateMutation.isPending}
                    className="btn-primary text-sm w-full bg-accent text-accent-foreground hover:bg-accent/90"
                >
                    {updateMutation.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <><Plus className="h-4 w-4" /> Add AI Question</>}
                </button>
            </div>
        </div>
    );
}
