function Invoke-Sql($query) {
    $body = @{ query = $query } | ConvertTo-Json -Depth 5
    try {
        $r = Invoke-RestMethod `
            -Method POST `
            -Uri "https://api.supabase.com/v1/projects/pqcubmuzrlvwjurqvdmc/database/query" `
            -Headers @{ "Authorization" = "Bearer sbp_fd2305aaf509f0641fad4609d0f13cf1c50f0748"; "Content-Type" = "application/json" } `
            -Body $body
        Write-Host "  OK" -ForegroundColor Green
    } catch {
        $msg = $_.ErrorDetails.Message
        if ($msg -like "*already exists*" -or $msg -like "*duplicate*") {
            Write-Host "  SKIP" -ForegroundColor Yellow
        } else {
            Write-Host "  ERROR: $msg" -ForegroundColor Red
        }
    }
}

$policies = @(
    'CREATE POLICY "Users can view own profile" ON public.profiles FOR SELECT USING (auth.uid() = id)',
    'CREATE POLICY "Users can update own profile" ON public.profiles FOR UPDATE USING (auth.uid() = id)',
    'CREATE POLICY "Users can insert own profile" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id)',
    'CREATE POLICY "Instructors can view student profiles" ON public.profiles FOR SELECT USING (exists (select 1 from public.profiles where id = auth.uid() and role in (''instructor'',''admin'')))',
    'CREATE POLICY "Students can view own submissions" ON public.submissions FOR SELECT USING (auth.uid() = student_id)',
    'CREATE POLICY "Students can insert own submissions" ON public.submissions FOR INSERT WITH CHECK (auth.uid() = student_id)',
    'CREATE POLICY "Students can update own pending submissions" ON public.submissions FOR UPDATE USING (auth.uid() = student_id and status = ''pending'')',
    'CREATE POLICY "Instructors can view all submissions" ON public.submissions FOR SELECT USING (exists (select 1 from public.profiles where id = auth.uid() and role in (''instructor'',''admin'')))',
    'CREATE POLICY "Students can view own viva" ON public.viva_sessions FOR SELECT USING (exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid()))',
    'CREATE POLICY "Users see own notifications" ON public.notifications FOR SELECT USING (auth.uid() = user_id)',
    'CREATE POLICY "Assignments are publicly viewable when published" ON public.assignments FOR SELECT USING (is_published = true OR exists (select 1 from public.profiles where id = auth.uid() and role in (''instructor'',''admin'')))',
    'CREATE POLICY "Students can view own behavior" ON public.behavior_sessions FOR SELECT USING (exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid()))',
    'CREATE POLICY "Students can insert own behavior" ON public.behavior_sessions FOR INSERT WITH CHECK (exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid()))',
    'CREATE POLICY "Courses visible to enrolled students" ON public.courses FOR SELECT USING (is_active = true)',
    'CREATE POLICY "Instructors manage courses" ON public.courses FOR ALL USING (exists (select 1 from public.profiles where id = auth.uid() and role in (''instructor'',''admin'')))'
)

foreach ($p in $policies) {
    Write-Host "Policy: $($p.Substring(15, [Math]::Min(50, $p.Length-15)))..."
    Invoke-Sql $p
}

Write-Host "`nAll RLS policies done!" -ForegroundColor Cyan
