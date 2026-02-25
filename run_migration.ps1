function Invoke-Sql($query) {
  $body = @{ query = $query } | ConvertTo-Json -Depth 5
  try {
    $r = Invoke-RestMethod `
      -Method POST `
      -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query" `
      -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
      -Body $body `
      -ErrorAction Stop
    Write-Host "OK" -ForegroundColor Green
  }
  catch {
    $msg = $_.ErrorDetails.Message
    if ($msg -like "*already exists*" -or $msg -like "*duplicate*") {
      Write-Host "SKIP (already exists)" -ForegroundColor Yellow
    }
    else {
      Write-Host "ERROR: $msg" -ForegroundColor Red
    }
  }
}

Write-Host "1. Extensions..."
Invoke-Sql 'create extension if not exists "uuid-ossp";'

Write-Host "2. Profiles table..."
Invoke-Sql @'
create table if not exists public.profiles (
  id uuid references auth.users(id) on delete cascade not null,
  role text not null check (role in ('student', 'instructor', 'admin')) default 'student',
  full_name text not null,
  institution text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id)
);
'@

Write-Host "3. handle_new_user trigger..."
Invoke-Sql @'
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    coalesce(new.raw_user_meta_data->>'role', 'student')
  )
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer;
'@

Invoke-Sql @'
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'on_auth_user_created') THEN
    CREATE TRIGGER on_auth_user_created
      AFTER INSERT ON auth.users
      FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();
  END IF;
END $$;
'@

Write-Host "4. Courses + Enrollments..."
Invoke-Sql @'
create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  instructor_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text,
  course_code text unique,
  is_active boolean not null default true,
  viva_questions jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  unique (course_id, student_id)
);
'@

Write-Host "5. Assignments + MCQ..."
Invoke-Sql @'
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses(id) on delete cascade,
  title text not null,
  description text,
  type text not null check (type in ('essay', 'programming', 'mcq')),
  programming_language text,
  deadline timestamptz,
  max_score float not null default 100,
  risk_threshold float not null default 0.65,
  is_published boolean not null default false,
  viva_questions jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.mcq_questions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  question_text text not null,
  options jsonb not null,
  correct_option_id text not null,
  points float not null default 1,
  order_index integer not null default 0
);
'@

Write-Host "6. Submissions..."
Invoke-Sql @'
create table if not exists public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  content text,
  mcq_answers jsonb,
  file_url text,
  submission_time timestamptz not null default now(),
  time_spent_seconds integer not null default 0,
  edit_count integer not null default 0,
  paste_count integer not null default 0,
  tab_switch_count integer not null default 0,
  risk_score float not null default 0 check (risk_score >= 0 and risk_score <= 1),
  status text not null default 'pending' check (status in ('pending', 'grading', 'graded', 'viva_required', 'viva_complete', 'flagged')),
  grade float,
  grade_breakdown jsonb,
  feedback text,
  integrity_flag boolean not null default false,
  graded_at timestamptz,
  graded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.submission_versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  content_snapshot text not null,
  version_number integer not null,
  saved_at timestamptz not null default now()
);
'@

Write-Host "7. Behavior sessions..."
Invoke-Sql @'
create table if not exists public.behavior_sessions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  avg_typing_speed float,
  peak_typing_speed float,
  idle_time_seconds integer not null default 0,
  keystroke_count integer not null default 0,
  copy_paste_events integer not null default 0,
  backspace_count integer not null default 0,
  focus_lost_count integer not null default 0,
  burst_typing_intervals integer not null default 0,
  mouse_events_count integer not null default 0,
  raw_events jsonb,
  created_at timestamptz not null default now()
);
'@

Write-Host "8. Fingerprints + Similarity + Viva + Notifications..."
Invoke-Sql @'
create table if not exists public.writing_fingerprints (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  assignment_id uuid references public.assignments(id),
  avg_sentence_length float, avg_word_length float, vocabulary_richness float,
  function_word_ratio float, punctuation_density float,
  avg_identifier_length float, comment_density float, nesting_depth_avg float,
  code_complexity_score float, ast_structure_hash text,
  submission_count integer not null default 1,
  created_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.similarity_reports (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  structural_similarity_max float not null default 0,
  semantic_similarity_max float not null default 0,
  fingerprint_deviation float not null default 0,
  suspicious_pairs jsonb, analysis_method text,
  created_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.viva_sessions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions(id) on delete cascade,
  triggered_by_risk_score float,
  questions jsonb not null,
  answers jsonb,
  follow_up_problem jsonb,
  evaluation_score float, evaluation_notes text,
  completed boolean not null default false,
  started_at timestamptz, completed_at timestamptz,
  created_at timestamptz not null default now()
);
'@
Invoke-Sql @'
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  type text not null, title text not null, message text not null,
  metadata jsonb, is_read boolean not null default false,
  created_at timestamptz not null default now()
);
'@

Write-Host "9. RLS policies..."
Invoke-Sql @'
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
'@

Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can view own profile') THEN
    CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can update own profile') THEN
    CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users can insert own profile') THEN
    CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Students can view own submissions') THEN
    CREATE POLICY "Students can view own submissions" ON public.submissions FOR SELECT USING (auth.uid() = student_id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Students can insert own submissions') THEN
    CREATE POLICY "Students can insert own submissions" ON public.submissions FOR INSERT WITH CHECK (auth.uid() = student_id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Instructors can view all submissions') THEN
    CREATE POLICY "Instructors can view all submissions" ON public.submissions FOR SELECT USING (
      exists (select 1 from public.profiles where id = auth.uid() and role in ('instructor','admin'))
    );
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Students can view own viva') THEN
    CREATE POLICY "Students can view own viva" ON public.viva_sessions FOR SELECT USING (
      exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid())
    );
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Users see own notifications') THEN
    CREATE POLICY "Users see own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id);
  END IF;
END $$;
"@
Invoke-Sql @"
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE policyname = 'Assignments are publicly viewable when published') THEN
    CREATE POLICY "Assignments are publicly viewable when published" ON public.assignments FOR SELECT USING (is_published = true OR exists (select 1 from public.profiles where id = auth.uid() and role in ('instructor','admin')));
  END IF;
END $$;
"@

Write-Host "10. Indexes..."
Invoke-Sql @'
create index if not exists idx_submissions_assignment on public.submissions(assignment_id);
create index if not exists idx_submissions_student on public.submissions(student_id);
create index if not exists idx_submissions_risk on public.submissions(risk_score desc);
create index if not exists idx_behavior_submission on public.behavior_sessions(submission_id);
create index if not exists idx_fingerprints_student on public.writing_fingerprints(student_id);
create index if not exists idx_similarity_submission on public.similarity_reports(submission_id);
create index if not exists idx_viva_submission on public.viva_sessions(submission_id);
create index if not exists idx_notifications_user on public.notifications(user_id, is_read);
create index if not exists idx_enrollments_course on public.enrollments(course_id);
create index if not exists idx_enrollments_student on public.enrollments(student_id);
'@

Write-Host "11. updated_at trigger function..."
Invoke-Sql @'
create or replace function public.update_updated_at_column()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;
'@

Write-Host "Done! Migration complete." -ForegroundColor Cyan
