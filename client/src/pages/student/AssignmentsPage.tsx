import { useQuery } from '@tanstack/react-query';
import { assignmentService } from '../../services/api';
import { Link } from 'react-router-dom';
import { BookOpen, Clock, Code, FileText, List, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { formatDistanceToNow } from 'date-fns';

const typeIcons = {
    essay: FileText,
    programming: Code,
    mcq: List,
};

function isValidDate(d: string | null) {
    if (!d) return false;
    const dt = new Date(d);
    return !isNaN(dt.getTime()) && dt.getFullYear() < 9999;
}

export function AssignmentsPage() {
    const { data: assignments = [], isLoading } = useQuery({
        queryKey: ['assignments'],
        queryFn: assignmentService.list,
    });

    return (
        <div className="space-y-6">
            <div className="page-header">
                <h1>Assignments</h1>
                <p>All available assignments from your enrolled courses.</p>
            </div>

            {isLoading ? (
                <div className="flex justify-center py-20">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
                </div>
            ) : assignments.length === 0 ? (
                <div className="glass-card flex flex-col items-center justify-center py-20 gap-4">
                    <BookOpen className="h-16 w-16 text-muted-foreground/20" />
                    <p className="text-muted-foreground">No assignments available.</p>
                </div>
            ) : (
                <div className="grid gap-4">
                    {assignments.map((a: {
                        id: string;
                        title: string;
                        type: 'essay' | 'programming' | 'mcq';
                        courses: { title: string } | null;
                        deadline: string | null;
                        description: string;
                    }, i: number) => {
                        const Icon = typeIcons[a.type] || BookOpen;
                        return (
                            <motion.div
                                key={a.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.05 }}
                                className="glass-card p-5 flex items-start gap-4 hover:border-primary/30 transition-colors"
                            >
                                <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-primary/15">
                                    <Icon className="h-5 w-5 text-primary" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="font-semibold text-foreground">{a.title}</h3>
                                        <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground capitalize">
                                            {a.type}
                                        </span>
                                        {a.courses && (
                                            <span className="rounded-md bg-accent/10 text-accent px-2 py-0.5 text-xs font-medium">
                                                {a.courses.title}
                                            </span>
                                        )}
                                    </div>
                                    {a.description && (
                                        <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{a.description}</p>
                                    )}
                                    {isValidDate(a.deadline) && (() => {
                                        const dl = a.deadline as string;
                                        const isOverdue = new Date(dl) < new Date();
                                        return (
                                            <div className={`flex items-center gap-1.5 mt-2 text-xs ${isOverdue ? 'text-danger-500' : 'text-muted-foreground'}`}>
                                                <Clock className="h-3.5 w-3.5" />
                                                {isOverdue ? 'Overdue' : `Due ${formatDistanceToNow(new Date(dl), { addSuffix: true })}`}
                                            </div>
                                        );
                                    })()}
                                </div>
                                <Link
                                    to={`/assignments/${a.id}/submit`}
                                    className="btn-primary flex-shrink-0 text-sm px-4 py-2"
                                >
                                    Submit
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </Link>
                            </motion.div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
