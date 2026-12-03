-- Practice-session transcripts for the hosted app (PRACTICE_STORAGE=supabase).
--
-- Run once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.
-- Safe to run again; it only creates what is missing and replaces the function.
--
-- One row per practice session. `data` holds the same Transcript JSON the file
-- store writes locally (lib/chat/types.ts), so the app code is identical in
-- both modes. Only the Next.js server reads and writes this table, with the
-- server-only SUPABASE_SECRET_KEY; row level security is on with no policies,
-- so the browser's publishable key cannot read or change transcripts.

create table if not exists public.practice_transcripts (
    session_id text primary key check (
        session_id ~ '^[A-Za-z0-9_-]{8,64}$'
    ),
    owner_id uuid references auth.users (id) on delete cascade,
    data jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists practice_transcripts_owner_updated on public.practice_transcripts (owner_id, updated_at desc);

alter table public.practice_transcripts enable row level security;

revoke all on
table public.practice_transcripts
from anon, authenticated;
-- New Supabase projects do not grant table access automatically; the server
-- key (service_role) needs it explicitly. Never grant anon or authenticated.
grant
select,
insert
,
update,
delete on
table public.practice_transcripts to service_role;

-- Appends one entry atomically. The row lock means two server instances (for
-- example text chat and the voice agent at the same moment) can never give two
-- entries the same seq or overwrite each other. p_ended_at marks the session
-- ended in the same write (used by "End session").
create or replace function public.append_practice_transcript_entry(
  p_session_id text,
  p_entry jsonb,
  p_ended_at text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_data jsonb;
  v_entries jsonb;
begin
  select data into v_data
    from public.practice_transcripts
   where session_id = p_session_id
   for update;
  if v_data is null then
    raise exception 'practice transcript % not found', p_session_id
      using errcode = 'P0002';
  end if;

  v_entries := coalesce(v_data -> 'entries', '[]'::jsonb);
  v_data := jsonb_set(
    v_data,
    '{entries}',
    v_entries || jsonb_build_array(
      jsonb_set(p_entry, '{seq}', to_jsonb(jsonb_array_length(v_entries) + 1))
    )
  );
  v_data := jsonb_set(v_data, '{updatedAt}', p_entry -> 'timestamp');
  if p_ended_at is not null and v_data ->> 'endedAt' is null then
    v_data := jsonb_set(v_data, '{endedAt}', to_jsonb(p_ended_at));
  end if;

  update public.practice_transcripts
     set data = v_data, updated_at = now()
   where session_id = p_session_id;
  return v_data;
end;
$$;

revoke all on function public.append_practice_transcript_entry (text, jsonb, text)
from public, anon, authenticated;

grant
execute on function public.append_practice_transcript_entry (text, jsonb, text) to service_role;