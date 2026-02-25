-- ============================================================
-- Anti-Cheat Adaptive Grading System - Supabase Schema
-- Run in Supabase SQL Editor (in order)
-- ============================================================

-- Enable UUID extension
create extension if not exists "uuid-ossp";
create extension if not exists "vector"; -- for embedding similarity

-- ============================================================
-- 1. PROFILES (extends Supabase auth.users)
-- ============================================================
create table public.profiles (
  id uuid references auth.users(id) on delete cascade not null,
  role text not null check (role in ('student', 'instructor', 'admin')) default 'student',
  full_name text not null,
  institution text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id)
);

-- Auto-create profile on signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    coalesce(new.raw_user_meta_data->>'role', 'student')
  );
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- 2. COURSES
-- ============================================================
create table public.courses (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  course_code text unique,
  is_active boolean not null default true,
  viva_questions jsonb, -- [{id, text}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Course enrollments
create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (course_id, student_id)
);

-- ============================================================
-- 3. ASSIGNMENTS
-- ============================================================
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text,
  type text not null check (type in ('essay', 'programming', 'mcq')),
  programming_language text, -- e.g. 'javascript', 'python'
  deadline timestamptz,
  max_score float not null default 100,
  risk_threshold float not null default 0.65, -- trigger viva above this
  is_published boolean not null default false,
  viva_questions jsonb, -- [{id, text}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- MCQ questions store
create table public.mcq_questions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  question_text text not null,
  options jsonb not null, -- [{id,text}]
  correct_option_id text not null,
  points float not null default 1,
  order_index integer not null default 0
);

-- ============================================================
-- 4. SUBMISSIONS
-- ============================================================
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  content text,                          -- essay/code text
  mcq_answers jsonb,                     -- {questionId: optionId}
  file_url text,                         -- optional uploaded file
  submission_time timestamptz not null default now(),
  time_spent_seconds integer not null default 0,
  edit_count integer not null default 0,
  paste_count integer not null default 0,
  tab_switch_count integer not null default 0,
  risk_score float not null default 0 check (risk_score >= 0 and risk_score <= 1),
  status text not null default 'pending' check (status in ('pending', 'grading', 'graded', 'viva_required', 'viva_complete', 'flagged')),
  grade float,
  grade_breakdown jsonb, -- {criteria: score}
  feedback text,
  integrity_flag boolean not null default false,
  graded_at timestamptz,
  graded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

-- Version / incremental saves
create table public.submission_versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  content_snapshot text not null,
  version_number integer not null,
  saved_at timestamptz not null default now()
);

-- ============================================================
-- 5. BEHAVIOR SESSIONS
-- ============================================================
create table public.behavior_sessions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  avg_typing_speed float,          -- chars/min
  peak_typing_speed float,
  idle_time_seconds integer not null default 0,
  keystroke_count integer not null default 0,
  copy_paste_events integer not null default 0,
  backspace_count integer not null default 0,
  focus_lost_count integer not null default 0,  -- tab switches
  burst_typing_intervals integer not null default 0, -- suspicious bursts
  mouse_events_count integer not null default 0,
  raw_events jsonb,                -- timestamped event log
  created_at timestamptz not null default now()
);

-- ============================================================
-- 6. WRITING / CODE FINGERPRINTS
-- ============================================================
create table public.writing_fingerprints (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  assignment_id uuid references public.assignments(id),
  -- Essay fingerprints
  avg_sentence_length float,
  avg_word_length float,
  vocabulary_richness float,       -- type-to-token ratio
  function_word_ratio float,
  punctuation_density float,
  -- Code fingerprints
  avg_identifier_length float,
  comment_density float,           -- comments per LOC
  nesting_depth_avg float,
  code_complexity_score float,     -- cyclomatic
  ast_structure_hash text,
  -- Meta
  submission_count integer not null default 1,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 7. SIMILARITY REPORTS
-- ============================================================
create table public.similarity_reports (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  -- vs class
  structural_similarity_max float not null default 0,    -- most similar peer AST
  semantic_similarity_max float not null default 0,       -- highest cosine sim
  -- vs own history
  fingerprint_deviation float not null default 0,         -- how far from own style
  -- flags
  suspicious_pairs jsonb,   -- [{submissionId, score}]
  analysis_method text,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 8. VIVA SESSIONS
-- ============================================================
create table public.viva_sessions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  triggered_by_risk_score float,
  questions jsonb not null,    -- [{id, question, context}]
  answers jsonb,               -- [{questionId, answer, timestamp}]
  follow_up_problem jsonb,     -- {prompt, sampleSolution}
  evaluation_score float,
  evaluation_notes text,
  completed boolean not null default false,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 9. NOTIFICATIONS
-- ============================================================
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null, -- 'viva_triggered', 'graded', 'flagged', etc.
  title text not null,
  message text not null,
  metadata jsonb,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ============================================================
-- 10. ROW LEVEL SECURITY
-- ============================================================
alter table public.profiles enable row level security;
alter table public.courses enable row level security;
alter table public.enrollments enable row level security;
alter table public.assignments enable row level security;
alter table public.submissions enable row level security;
alter table public.behavior_sessions enable row level security;
alter table public.writing_fingerprints enable row level security;
alter table public.similarity_reports enable row level security;
alter table public.viva_sessions enable row level security;
alter table public.notifications enable row level security;

-- Profiles: users see own, instructors/admins see all
create policy "Users can view own profile" on public.profiles
  for select using (auth.uid() = id);

create policy "Instructors can view student profiles" on public.profiles
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role in ('instructor','admin'))
  );

create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id);

-- Submissions: students see own, instructors see their course submissions
create policy "Students can view own submissions" on public.submissions
  for select using (auth.uid() = student_id);

create policy "Students can insert own submissions" on public.submissions
  for insert with check (auth.uid() = student_id);

create policy "Students can update own pending submissions" on public.submissions
  for update using (auth.uid() = student_id and status = 'pending');

create policy "Instructors can view all submissions" on public.submissions
  for select using (
    exists (select 1 from public.profiles where id = auth.uid() and role in ('instructor','admin'))
  );

-- Viva: students see their own
create policy "Students can view own viva" on public.viva_sessions
  for select using (
    exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid())
  );

-- Notifications: users see own
create policy "Users see own notifications" on public.notifications
  for select using (auth.uid() = user_id);

-- ============================================================
-- 11. INDEXES FOR PERFORMANCE
-- ============================================================
create index idx_submissions_assignment on public.submissions(assignment_id);
create index idx_submissions_student on public.submissions(student_id);
create index idx_submissions_risk on public.submissions(risk_score desc);
create index idx_behavior_submission on public.behavior_sessions(submission_id);
create index idx_fingerprints_student on public.writing_fingerprints(student_id);
create index idx_similarity_submission on public.similarity_reports(submission_id);
create index idx_viva_submission on public.viva_sessions(submission_id);
create index idx_notifications_user on public.notifications(user_id, is_read);
create index idx_enrollments_course on public.enrollments(course_id);
create index idx_enrollments_student on public.enrollments(student_id);

-- ============================================================
-- 12. UPDATED_AT TRIGGERS
-- ============================================================
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

create trigger update_profiles_updated_at before update on public.profiles
  for each row execute procedure public.update_updated_at_column();

create trigger update_courses_updated_at before update on public.courses
  for each row execute procedure public.update_updated_at_column();
