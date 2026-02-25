import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { motion } from 'framer-motion';
import {
    LayoutDashboard, BookOpen, Shield, BarChart3,
    LogOut, Bell, ChevronRight, GraduationCap, Users, ClipboardList,
    Flame
} from 'lucide-react';

interface AppLayoutProps {
    isInstructor?: boolean;
}

export function AppLayout({ isInstructor = false }: AppLayoutProps) {
    const { profile, signOut } = useAuthStore();
    const location = useLocation();
    const navigate = useNavigate();
    const isInst = isInstructor || profile?.role === 'instructor' || profile?.role === 'admin';

    const studentNav = [
        { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/assignments', icon: BookOpen, label: 'Assignments' },
    ];

    const instructorNav = [
        { path: '/instructor/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
        { path: '/instructor/courses', icon: BookOpen, label: 'Courses' },
        { path: '/instructor/assignments', icon: ClipboardList, label: 'Assignments' },
    ];

    const nav = isInst ? instructorNav : studentNav;

    const handleSignOut = async () => {
        await signOut();
        navigate('/login');
    };

    return (
        <div className="flex h-screen bg-background overflow-hidden">
            {/* ── Sidebar ───────────────────────────────── */}
            <aside className="w-64 flex flex-col border-r border-border/60 bg-card/40 backdrop-blur-sm">
                {/* Logo */}
                <div className="flex items-center gap-3 px-6 py-5 border-b border-border/60">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/20">
                        <Shield className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                        <h2 className="text-sm font-bold text-foreground">GradeGuard</h2>
                        <p className="text-xs text-muted-foreground">AI Anti-Cheat</p>
                    </div>
                </div>

                {/* Role badge */}
                <div className="px-4 pt-4">
                    <span className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${isInst ? 'bg-accent/15 text-accent' : 'bg-primary/15 text-primary'
                        }`}>
                        {isInst ? <Users className="h-3 w-3" /> : <GraduationCap className="h-3 w-3" />}
                        {isInst ? 'Instructor' : 'Student'}
                    </span>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-3 py-4 space-y-1">
                    {nav.map(({ path, icon: Icon, label }) => (
                        <Link
                            key={path}
                            to={path}
                            className={`sidebar-item ${location.pathname === path ? 'active' : ''}`}
                        >
                            <Icon className="h-4 w-4 flex-shrink-0" />
                            <span className="flex-1">{label}</span>
                            {location.pathname === path && <ChevronRight className="h-3 w-3 opacity-60" />}
                        </Link>
                    ))}
                </nav>

                {/* User section */}
                <div className="p-4 border-t border-border/60 space-y-2">
                    <div className="flex items-center gap-3 px-3 py-2">
                        <div className="h-8 w-8 rounded-full bg-gradient-to-br from-primary to-accent flex items-center justify-center">
                            <span className="text-xs font-bold text-white">
                                {profile?.full_name?.charAt(0)?.toUpperCase() || 'U'}
                            </span>
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-xs font-semibold text-foreground truncate">{profile?.full_name}</p>
                            <p className="text-xs text-muted-foreground truncate">{profile?.institution || 'No institution'}</p>
                        </div>
                    </div>
                    <button
                        onClick={handleSignOut}
                        className="sidebar-item w-full text-muted-foreground hover:text-destructive"
                    >
                        <LogOut className="h-4 w-4" />
                        <span>Sign out</span>
                    </button>
                </div>
            </aside>

            {/* ── Main content ──────────────────────────── */}
            <main className="flex-1 flex flex-col overflow-hidden">
                {/* Top bar */}
                <header className="h-16 flex items-center px-8 border-b border-border/60 gap-4">
                    <div className="flex-1">
                        <div className="text-xs text-muted-foreground font-medium uppercase tracking-widest">
                            {isInst ? 'Instructor Portal' : 'Student Portal'}
                        </div>
                    </div>
                    <button className="relative flex h-9 w-9 items-center justify-center rounded-xl hover:bg-muted transition-colors">
                        <Bell className="h-4 w-4 text-muted-foreground" />
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-primary animate-pulse" />
                    </button>
                    {isInst && profile?.role !== 'instructor' && (
                        <Link to="/instructor/dashboard" className="btn-secondary text-xs px-3 py-1.5">
                            <Flame className="h-3.5 w-3.5 text-orange-400" />
                            Switch to Instructor
                        </Link>
                    )}
                    {!isInst && (profile?.role === 'instructor' || profile?.role === 'admin') && (
                        <Link to="/instructor/dashboard" className="btn-secondary text-xs px-3 py-1.5">
                            <BarChart3 className="h-3.5 w-3.5" />
                            Instructor View
                        </Link>
                    )}
                </header>

                {/* Page content */}
                <div className="flex-1 overflow-y-auto p-8">
                    <motion.div
                        key={location.pathname}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.2, ease: 'easeOut' }}
                    >
                        <Outlet />
                    </motion.div>
                </div>
            </main>
        </div>
    );
}
