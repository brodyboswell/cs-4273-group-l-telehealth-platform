-- Educator workspace: saved clients (My Clients), student roster, assignments,
-- per-student assignment status, and manually entered grades.
--
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Re-running is safe; tables are created only if missing and policies are replaced.
--
-- Every row belongs to the educator who created it (educator_id = auth.uid()),
-- and row-level security limits each signed-in user to their own rows.

create table if not exists public.educator_clients (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  gender text not null check (gender in ('Boy', 'Girl', 'Nonbinary', 'Prefer not to say')),
  age smallint not null check (age between 4 and 17),
  scenario text not null check (char_length(scenario) between 1 and 5000),
  avatar text not null check (avatar like '/avatars/%.svg'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists educator_clients_educator_idx
  on public.educator_clients (educator_id, updated_at desc);

create table if not exists public.roster_students (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email text not null check (
    email = lower(email)
    and char_length(email) <= 254
    and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
  ),
  is_test boolean not null default false,
  created_at timestamptz not null default now(),
  unique (educator_id, email)
);

create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- No action: a client cannot be deleted while an assignment still uses it.
  client_id uuid not null references public.educator_clients (id),
  due_date date not null,
  created_at timestamptz not null default now()
);
create index if not exists assignments_educator_idx
  on public.assignments (educator_id, due_date);

create table if not exists public.assignment_students (
  assignment_id uuid not null references public.assignments (id) on delete cascade,
  student_id uuid not null references public.roster_students (id) on delete cascade,
  educator_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  status text not null default 'not_started'
    check (status in ('not_started', 'in_progress', 'completed')),
  completed_at timestamptz,
  -- Rubric criterion id -> score 0-3, entered by the educator.
  scores jsonb check (scores is null or jsonb_typeof(scores) = 'object'),
  feedback text check (feedback is null or char_length(feedback) <= 5000),
  rubric_version text,
  graded_at timestamptz,
  primary key (assignment_id, student_id)
);
create index if not exists assignment_students_student_idx
  on public.assignment_students (student_id);

alter table public.educator_clients enable row level security;
alter table public.roster_students enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_students enable row level security;

revoke all on public.educator_clients, public.roster_students,
  public.assignments, public.assignment_students from anon;
grant select, insert, update, delete on public.educator_clients, public.roster_students,
  public.assignments, public.assignment_students to authenticated;

drop policy if exists "Educators manage their clients" on public.educator_clients;
create policy "Educators manage their clients" on public.educator_clients
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (educator_id = (select auth.uid()));

drop policy if exists "Educators manage their roster" on public.roster_students;
create policy "Educators manage their roster" on public.roster_students
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (educator_id = (select auth.uid()));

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
  );

drop policy if exists "Educators manage assignment progress" on public.assignment_students;
create policy "Educators manage assignment progress" on public.assignment_students
  for all to authenticated
  using (educator_id = (select auth.uid()))
  with check (
    educator_id = (select auth.uid())
    and exists (
      select 1 from public.assignments a
      where a.id = assignment_id and a.educator_id = (select auth.uid())
    )
    and exists (
      select 1 from public.roster_students s
      where s.id = student_id and s.educator_id = (select auth.uid())
    )
  );
