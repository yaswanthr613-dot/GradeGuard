import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { courseService } from '../../services/api';
import { BookOpen, Cpu, FlaskConical, Calculator, Zap, Pencil, Search, Trash2, Plus, MessageSquare, X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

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
};

export function InstructorCourses() {
    const qc = useQueryClient();
    const [showForm, setShowForm] = useState(false);
    const [form, setForm] = useState(DEFAULT_FORM);
    const [expandedAiChat, setExpandedAiChat] = useState<string | null>(null);

    const { data: courses = [], isLoading } = useQuery({
        queryKey: ['instructor-courses'],
        queryFn: courseService.list,
    });

    const createMutation = useMutation({
        mutationFn: courseService.create,
        onSuccess: () => {
            qc.invalidateQueries({ queryKey: ['instructor-courses'] });
            setShowForm(false);
            setForm(DEFAULT_FORM);
        },
    });

    const deleteMutation = useMutation({
        mutationFn: courseService.delete,
        onSuccess: () => qc.invalidateQueries({ queryKey: ['instructor-courses'] }),
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        createMutation.mutate(form);
    };

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div className="page-header mb-0">
                    <h1>Courses</h1>
                    <p>Manage your courses and course-level settings.</p>
                </div>
                <button onClick={() => setShowForm(!showForm)} className="btn-primary">
                    <Plus className="h-4 w-4" />
                    New Course
                </button>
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
                        <h3 className="font-semibold">Create New Course</h3>
                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Title</label>
                                <input
                                    id="course-title"
                                    value={form.title}
                                    onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
                                    placeholder="e.g. Intro to Astrophysics"
                                    required
                                    className="input-base"
                                />
                            </div>

                            <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Description</label>
                                <textarea
                                    id="course-desc"
                                    value={form.description}
                                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                                    rows={3}
                                    placeholder="Course overview..."
                                    className="input-base resize-none"
                                />
                            </div>
                        </div>

                        {createMutation.isError && (
                            <p className="text-xs text-danger-500">
                                {(createMutation.error as Error)?.message ?? 'Failed to create course.'}
                            </p>
                        )}

                        <div className="flex gap-3 justify-end">
                            <button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button>
                            <button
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

            {/* Courses list */}
            {isLoading ? (
                <div className="flex justify-center py-16"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
            ) : (
                <div className="grid gap-4">
                    {(courses as {
                        id: string; title: string; description: string;
                        viva_questions?: { id: string; text: string }[];
                    }[]).map((c, i) => {
                        const field = COURSE_FIELDS[c.title] ?? 'Other';
                        const meta = FIELD_META[field];
                        const Icon = meta?.icon || BookOpen;
                        const isAiChatOpen = expandedAiChat === c.id;

                        return (
                            <motion.div key={c.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }} className="glass-card p-5 flex flex-col gap-3">
                                <div className="flex items-start gap-4">
                                    <div className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-muted`}>
                                        <Icon className={`h-5 w-5 ${meta?.color || 'text-muted-foreground'}`} />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h3 className="font-semibold">{c.title}</h3>
                                            {field !== 'Other' && (
                                                <span className="rounded-md bg-muted px-2 py-0.5 text-xs text-muted-foreground capitalize">{field}</span>
                                            )}
                                        </div>
                                        {c.description && <p className="text-sm text-muted-foreground mt-1 line-clamp-2">{c.description}</p>}
                                    </div>
                                    <div className="flex items-center gap-2 flex-shrink-0">
                                        <button
                                            onClick={() => setExpandedAiChat(isAiChatOpen ? null : c.id)}
                                            className={`btn-secondary text-xs px-3 py-1.5 ${isAiChatOpen ? 'border-primary text-primary' : ''}`}
                                            title="Add Custom Course AI Chat Questions"
                                        >
                                            <MessageSquare className="h-3.5 w-3.5" />
                                            {isAiChatOpen ? 'Hide Course AI Qs' : 'Course AI Qs'}
                                        </button>
                                        <button onClick={() => deleteMutation.mutate(c.id)} className="p-2 rounded-lg hover:bg-destructive/10 hover:text-destructive transition-colors text-muted-foreground">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                                {/* Question Builder */}
                                {isAiChatOpen && <CourseAiChatQuestionBuilder course={c} />}
                            </motion.div>
                        );
                    })}
                    {(courses as unknown[]).length === 0 && (
                        <div className="text-center py-16 text-muted-foreground">
                            <BookOpen className="h-10 w-10 mx-auto mb-3 opacity-40" />
                            <p>No courses yet. Create your first one above.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

// ── Inline AI Chat Question Builder ───────────────────────────────────────────
function CourseAiChatQuestionBuilder({ course }: { course: any }) {
    const qc = useQueryClient();
    const [questionText, setQuestionText] = useState('');

    const updateMutation = useMutation({
        mutationFn: (updates: any) => courseService.update(course.id, updates),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['instructor-courses'] }),
    });

    const questions = Array.isArray(course.viva_questions) ? course.viva_questions : [];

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
                    Custom Course AI Chat Questions
                    <span className="ml-auto text-xs text-muted-foreground font-normal">{questions.length} question(s)</span>
                </h4>
                <p className="text-xs text-muted-foreground">
                    Define global verification questions for this course. Standard assignments within this course will use these AI questions if they do not have their own specific AI questions.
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
                    placeholder="Enter course-level verification question (e.g., 'What core Computer Science concept is being tested here?')"
                    rows={2}
                    className="input-base resize-none text-sm"
                />
                <button
                    onClick={handleAdd}
                    disabled={!questionText.trim() || updateMutation.isPending}
                    className="btn-primary text-sm w-full bg-accent text-accent-foreground hover:bg-accent/90"
                >
                    {updateMutation.isPending ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <><Plus className="h-4 w-4" /> Add Course AI Question</>}
                </button>
            </div>
        </div>
    );
}
