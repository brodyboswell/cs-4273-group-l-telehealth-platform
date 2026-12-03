-- Apply after 20261130000000_practice_transcripts.sql, before deploying saved feedback.
-- Multiple transcript snapshots may be assessed; retain the original result for each.
create table if not exists public.practice_feedback (
  session_id text not null references public.practice_transcripts(session_id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  transcript_hash text not null check (transcript_hash ~ '^[a-f0-9]{64}$'),
  transcript_entry_count integer not null check (transcript_entry_count >= 0),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  created_at timestamptz not null default now(),
  primary key (session_id, transcript_hash)
);

create index if not exists practice_feedback_owner_session
  on public.practice_feedback(owner_id, session_id, transcript_entry_count desc, created_at desc);

alter table public.practice_feedback enable row level security;
revoke all on table public.practice_feedback from public, anon, authenticated, service_role;
grant select, insert on table public.practice_feedback to service_role;

-- Check completion under the same row lock used to append. An agent on another
-- server must not write past the end marker after checking an older snapshot.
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
  select data into v_data from public.practice_transcripts
    where session_id = p_session_id for update;
  if v_data is null then
    raise exception 'practice transcript % not found', p_session_id using errcode = 'P0002';
  end if;

  if v_data ->> 'endedAt' is not null then
    -- A retried End request is idempotent even across server instances.
    if p_ended_at is not null then return v_data; end if;
    raise exception 'practice session has ended' using errcode = 'P0001';
  end if;

  v_entries := coalesce(v_data -> 'entries', '[]'::jsonb);
  v_data := jsonb_set(v_data, '{entries}', v_entries || jsonb_build_array(
    jsonb_set(p_entry, '{seq}', to_jsonb(jsonb_array_length(v_entries) + 1))
  ));
  v_data := jsonb_set(v_data, '{updatedAt}', p_entry -> 'timestamp');
  if p_ended_at is not null then
    v_data := jsonb_set(v_data, '{endedAt}', to_jsonb(p_ended_at));
  end if;
  update public.practice_transcripts set data = v_data, updated_at = now()
    where session_id = p_session_id;
  return v_data;
end;
$$;
revoke all on function public.append_practice_transcript_entry(text, jsonb, text) from public, anon, authenticated;
grant execute on function public.append_practice_transcript_entry(text, jsonb, text) to service_role;
