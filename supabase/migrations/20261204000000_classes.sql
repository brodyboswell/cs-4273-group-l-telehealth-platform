-- Classes with join codes, assignment attempts, and student names.
--
-- Educators create a class and share its code; students enter the code to
-- join, then see the class's assignments, practice attempts, and grades.
-- Each assignment allows a set number of attempts and keeps either the latest
-- or the highest grade.
--
-- Run after 20261201000000_educator_workspace.sql and
-- 20261203010000_mentor_account_approval.sql, in the Supabase SQL Editor.
-- Safe to rerun.
begin;

create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  -- Copied from the educator's profile so students can see who teaches the class.
  instructor_name text check (instructor_name is null or char_length(instructor_name) <= 160),
  -- Six characters without 0/O or 1/I/L, so codes copied from a board aren't mistyped.
  code text not null unique check (code ~ '^[A-HJKMNP-Z2-9]{6}$'),
  joining_open boolean not null default true,
  -- Archived classes stay visible but accept no new students, assignments, or attempts.
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
-- For databases that ran an earlier draft of this file.
alter table public.classes
  add column if not exists joining_open boolean not null default true,
  add column if not exists archived_at timestamptz;
create index if not exists classes_educator_idx on public.classes (educator_id, created_at desc);

-- Both set only by security-definer functions below, from the student's own account.
alter table public.roster_students
  add column if not exists user_id uuid references auth.users (id) on delete set null,
  add column if not exists student_name text check (student_name is null or char_length(student_name) <= 101),
  add column if not exists student_gender text
    check (student_gender is null or student_gender in ('Woman', 'Man', 'Non-binary', 'Prefer not to say'));
create index if not exists roster_students_user_idx on public.roster_students (user_id);

create table if not exists public.class_members (
  class_id uuid not null references public.classes (id) on delete cascade,
  student_id uuid not null references public.roster_students (id) on delete cascade,
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (class_id, student_id)
);
create index if not exists class_members_student_idx on public.class_members (student_id);

-- No action on class_id: a class cannot be deleted while assignments (and their grades) use it.
alter table public.assignments
  add column if not exists class_id uuid references public.classes (id),
  add column if not exists max_attempts smallint not null default 1 check (max_attempts between 1 and 10),
  add column if not exists grade_policy text not null default 'latest' check (grade_policy in ('latest', 'highest'));
create index if not exists assignments_class_idx on public.assignments (class_id, due_date);

-- One row per try. Grades move here from assignment_students, whose scores,
-- feedback, rubric_version, and graded_at columns are no longer written.
create table if not exists public.assignment_attempts (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.roster_students (id) on delete cascade,
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  attempt_number smallint not null check (attempt_number between 1 and 10),
  -- Null for a grade entered without a practice session (the test student, or grades from before attempts).
  session_id text unique check (session_id is null or session_id ~ '^[A-Za-z0-9_-]{8,64}$'),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  scores jsonb check (scores is null or jsonb_typeof(scores) = 'object'),
  feedback text check (feedback is null or char_length(feedback) <= 5000),
  rubric_version text,
  graded_at timestamptz,
  -- No foreign key to assignment_students: with one, the API would see two
  -- paths between assignments and assignment_students and refuse to embed them.
  unique (assignment_id, student_id, attempt_number)
);
alter table public.assignment_attempts
  drop constraint if exists assignment_attempts_assignment_id_student_id_fkey;
create index if not exists assignment_attempts_student_idx on public.assignment_attempts (student_id);

-- Carry grades and completions from before attempts existed into attempt 1.
insert into public.assignment_attempts
  (assignment_id, student_id, educator_id, attempt_number, started_at, completed_at,
   scores, feedback, rubric_version, graded_at)
select s.assignment_id, s.student_id, s.educator_id, 1,
       coalesce(s.completed_at, s.graded_at, now()),
       coalesce(s.completed_at, s.graded_at, now()),
       s.scores, s.feedback, s.rubric_version, s.graded_at
  from public.assignment_students s
  where (s.scores is not null or s.status = 'completed')
    and not exists (
      select 1 from public.assignment_attempts a
      where a.assignment_id = s.assignment_id and a.student_id = s.student_id
    );

alter table public.classes enable row level security;
alter table public.class_members enable row level security;
alter table public.assignment_attempts enable row level security;

revoke all on public.classes, public.class_members, public.assignment_attempts from anon;
grant select, insert, delete on public.classes to authenticated;
grant update (name, instructor_name, code, joining_open, archived_at) on public.classes to authenticated;
grant select, insert, delete on public.class_members to authenticated;
-- Students write attempts only through start/complete_assignment_session.
grant select, delete on public.assignment_attempts to authenticated;
grant insert (assignment_id, student_id, educator_id, attempt_number, completed_at,
              scores, feedback, rubric_version, graded_at)
  on public.assignment_attempts to authenticated;
grant update (scores, feedback, rubric_version, graded_at) on public.assignment_attempts to authenticated;
-- Educators cannot set user_id themselves, so nothing appears on a student's
-- Courses page until that student enters the class code. Adding students by
-- email is gone; only the test student is inserted directly.
revoke insert, update on public.roster_students from authenticated;
grant insert (educator_id, email, is_test) on public.roster_students to authenticated;

-- Security definer so the student policies below don't re-enter roster_students RLS.
create or replace function public.my_roster_student_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.roster_students where user_id = (select auth.uid())
$$;
revoke all on function public.my_roster_student_ids() from public, anon;
grant execute on function public.my_roster_student_ids() to authenticated;

drop policy if exists "Educators manage their classes" on public.classes;
create policy "Educators manage their classes" on public.classes
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (educator_id = (select auth.uid()));

drop policy if exists "Students read classes they joined" on public.classes;
create policy "Students read classes they joined" on public.classes
  for select to authenticated
  using (id in (
    select m.class_id from public.class_members m
    where m.student_id in (select public.my_roster_student_ids())
  ));

drop policy if exists "Educators manage class members" on public.class_members;
create policy "Educators manage class members" on public.class_members
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (
    educator_id = (select auth.uid())
    and exists (
      select 1 from public.classes c
      where c.id = class_id and c.educator_id = (select auth.uid())
    )
    and exists (
      select 1 from public.roster_students s
      where s.id = student_id and s.educator_id = (select auth.uid())
    )
  );

drop policy if exists "Students read their memberships" on public.class_members;
create policy "Students read their memberships" on public.class_members
  for select to authenticated
  using (student_id in (select public.my_roster_student_ids()));

drop policy if exists "Students read their roster entries" on public.roster_students;
create policy "Students read their roster entries" on public.roster_students
  for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Educators manage their assignments" on public.assignments;
create policy "Educators manage their assignments" on public.assignments
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (
    educator_id = (select auth.uid())
    and exists (
      select 1 from public.educator_clients c
      where c.id = client_id and c.educator_id = (select auth.uid())
    )
    and (
      class_id is null
      or exists (
        select 1 from public.classes k
        where k.id = class_id and k.educator_id = (select auth.uid())
      )
    )
  );

drop policy if exists "Students read their assignments" on public.assignments;
create policy "Students read their assignments" on public.assignments
  for select to authenticated
  using (id in (
    select s.assignment_id from public.assignment_students s
    where s.student_id in (select public.my_roster_student_ids())
  ));

drop policy if exists "Students read their progress" on public.assignment_students;
create policy "Students read their progress" on public.assignment_students
  for select to authenticated
  using (student_id in (select public.my_roster_student_ids()));

drop policy if exists "Educators manage attempts" on public.assignment_attempts;
create policy "Educators manage attempts" on public.assignment_attempts
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (
    educator_id = (select auth.uid())
    and exists (
      select 1 from public.assignment_students s
      where s.assignment_id = assignment_attempts.assignment_id
        and s.student_id = assignment_attempts.student_id
        and s.educator_id = (select auth.uid())
    )
  );

drop policy if exists "Students read their attempts and grades" on public.assignment_attempts;
create policy "Students read their attempts and grades" on public.assignment_attempts
  for select to authenticated
  using (student_id in (select public.my_roster_student_ids()));

drop policy if exists "Students read assigned clients" on public.educator_clients;
create policy "Students read assigned clients" on public.educator_clients
  for select to authenticated
  using (id in (
    select a.client_id from public.assignments a
    where a.id in (
      select s.assignment_id from public.assignment_students s
      where s.student_id in (select public.my_roster_student_ids())
    )
  ));

-- Copies the signed-in student's name and gender onto their roster rows, so
-- educators see who joined instead of only an email.
create or replace function public.refresh_my_roster_name()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.roster_students r
    set student_name = nullif(left(btrim(concat_ws(' ',
      u.raw_user_meta_data ->> 'first_name',
      u.raw_user_meta_data ->> 'last_name')), 101), ''),
      student_gender = case
        when u.raw_user_meta_data ->> 'gender' in ('Woman', 'Man', 'Non-binary', 'Prefer not to say')
          then u.raw_user_meta_data ->> 'gender'
      end
    from auth.users u
    where u.id = (select auth.uid()) and r.user_id = u.id
$$;
revoke all on function public.refresh_my_roster_name() from public, anon;
grant execute on function public.refresh_my_roster_name() to authenticated;

-- Joins the signed-in, approved student to the class with this code. Returns
-- no row for an unknown code; outcome is 'joined', 'already_member', or 'closed'.
drop function if exists public.join_class(text);
create function public.join_class(p_code text)
returns table (joined_class_id uuid, joined_class_name text, outcome text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_role text;
  v_class public.classes%rowtype;
  v_student uuid;
begin
  if v_user is null then
    raise exception 'Sign in to join a class.' using errcode = '42501';
  end if;
  select lower(u.email), u.raw_user_meta_data ->> 'role'
    into v_email, v_role
    from auth.users u where u.id = v_user;
  if v_role is distinct from 'student' or v_email is null or not exists (
    select 1 from public.account_access a where a.user_id = v_user and a.approved
  ) then
    raise exception 'Only approved student accounts can join a class.' using errcode = '42501';
  end if;

  select * into v_class from public.classes c where c.code = upper(btrim(p_code));
  if not found then
    return;
  end if;

  if exists (
    select 1 from public.class_members m
    join public.roster_students r on r.id = m.student_id
    where m.class_id = v_class.id and r.user_id = v_user
  ) then
    return query select v_class.id, v_class.name, 'already_member'::text;
    return;
  end if;
  if not v_class.joining_open or v_class.archived_at is not null then
    return query select v_class.id, v_class.name, 'closed'::text;
    return;
  end if;

  insert into public.roster_students as r (educator_id, email, user_id)
    values (v_class.educator_id, v_email, v_user)
    on conflict (educator_id, email) do update set user_id = excluded.user_id
      where not r.is_test
    returning r.id into v_student;
  if v_student is null then
    raise exception 'This account cannot join the class.' using errcode = '42501';
  end if;
  perform public.refresh_my_roster_name();

  insert into public.class_members (class_id, student_id, educator_id)
    values (v_class.id, v_student, v_class.educator_id)
    on conflict do nothing;
  return query select v_class.id, v_class.name, 'joined'::text;
end;
$$;
revoke all on function public.join_class(text) from public, anon;
grant execute on function public.join_class(text) to authenticated;

-- Links a newly started practice session to the student's assignment. An
-- unfinished attempt is restarted with the new session instead of using up
-- another attempt. Returns 'started', 'no_attempts_left', 'archived', or 'not_found'.
drop function if exists public.start_assignment_session(uuid, text);
create function public.start_assignment_session(p_assignment_id uuid, p_session_id text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_student uuid;
  v_educator uuid;
  v_max smallint;
  v_archived timestamptz;
  v_open uuid;
  v_used integer;
begin
  select s.student_id, s.educator_id, a.max_attempts, k.archived_at
    into v_student, v_educator, v_max, v_archived
    from public.assignment_students s
    join public.assignments a on a.id = s.assignment_id
    left join public.classes k on k.id = a.class_id
    where s.assignment_id = p_assignment_id
      and s.student_id in (select public.my_roster_student_ids())
    for update of s;
  if not found then
    return 'not_found';
  end if;
  if v_archived is not null then
    return 'archived';
  end if;

  select t.id into v_open
    from public.assignment_attempts t
    where t.assignment_id = p_assignment_id and t.student_id = v_student and t.completed_at is null
    order by t.attempt_number desc
    limit 1;
  if v_open is not null then
    update public.assignment_attempts
      set session_id = p_session_id, started_at = now()
      where id = v_open and session_id is distinct from p_session_id;
  else
    select count(*) into v_used
      from public.assignment_attempts t
      where t.assignment_id = p_assignment_id and t.student_id = v_student;
    if v_used >= v_max then
      return 'no_attempts_left';
    end if;
    insert into public.assignment_attempts
      (assignment_id, student_id, educator_id, attempt_number, session_id)
      values (p_assignment_id, v_student, v_educator, v_used + 1, p_session_id);
  end if;

  update public.assignment_students
    set status = case when status = 'completed' then status else 'in_progress' end
    where assignment_id = p_assignment_id and student_id = v_student;
  return 'started';
end;
$$;
revoke all on function public.start_assignment_session(uuid, text) from public, anon;
grant execute on function public.start_assignment_session(uuid, text) to authenticated;

-- Marks the attempt for this session completed and returns its class, or
-- null when the session isn't an assignment attempt.
drop function if exists public.complete_assignment_session(text);
create function public.complete_assignment_session(p_session_id text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignment uuid;
  v_student uuid;
  v_class uuid;
begin
  update public.assignment_attempts t
    set completed_at = coalesce(t.completed_at, now())
    where t.session_id = p_session_id
      and t.student_id in (select public.my_roster_student_ids())
    returning t.assignment_id, t.student_id into v_assignment, v_student;
  if v_assignment is null then
    return null;
  end if;
  update public.assignment_students
    set status = 'completed', completed_at = coalesce(completed_at, now())
    where assignment_id = v_assignment and student_id = v_student;
  select a.class_id into v_class from public.assignments a where a.id = v_assignment;
  return v_class;
end;
$$;
revoke all on function public.complete_assignment_session(text) from public, anon;
grant execute on function public.complete_assignment_session(text) to authenticated;

commit;
