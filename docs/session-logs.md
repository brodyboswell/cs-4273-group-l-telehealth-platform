# Session history and saved feedback

Learners open **Account → Session logs** to browse their own sessions, newest updated
first, in pages of 20. Each session has a read-only conversation view, its client
profile, completion status, saved feedback (when available), and TXT/JSON transcript
downloads. Both completed and unfinished sessions appear. “Not ended” means no
completion was recorded; it does not imply that a learner is currently connected.

The existing end-session feedback dialog is unchanged. Its grading request saves
the report before displaying success. Ending still returns to session setup.
Opening history never generates another grade or calls an LLM. Older sessions
without reports remain readable and display “No feedback was saved.”

## Storage and deployment

Apply these migrations **in order**, using the Supabase SQL Editor or your normal
migration workflow, before deploying this feature:

1. `supabase/migrations/20261130000000_practice_transcripts.sql` (existing transcript store).
2. `supabase/migrations/20261203000000_saved_session_feedback.sql` (saved reports and completion guard).
3. `supabase/migrations/20261203010000_mentor_account_approval.sql` (approval gate for application access).
4. `supabase/migrations/20261203020000_admin_account_approval.sql` (restricted dashboard approval updates).

Configure Vercel Production with `PRACTICE_STORAGE=supabase`,
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and the server-only
`SUPABASE_SECRET_KEY`. Redeploy after code/environment changes. Never put the
secret key in a `NEXT_PUBLIC_` variable or give it to learners. This change does
not apply migrations or deploy automatically.

- **Supabase:** `practice_transcripts` holds the conversation. `practice_feedback`
  holds generated reports, linked by `session_id` and `owner_id`. Its `data` field
  contains the report, transcript hash, entry count, and source update timestamp.
  Both tables have RLS enabled with no browser policies; app access is server-only.
- **Local file mode:** transcripts remain in `TRANSCRIPT_DIR` (default
  `data/transcripts`). Reports are stored in its `feedback/<sessionId>/` subfolder.
- **Browser mode:** history is explicitly unavailable. Temporary sessionStorage
  snapshots are not uploaded or recovered. Feedback remains temporary too.

A report is keyed by a SHA-256 hash of the exact transcript assessed. Repeated
requests for that snapshot return the saved report. If conversation entries change,
a new report can be saved without overwriting the previous one. Simultaneous
requests may both call the grader, but only the first stored report for that
snapshot is returned. History selects the report with the greatest assessed entry
count, then the newest creation time. It identifies the assessed entry boundary
and warns when later conversation/activity entries were not included. A closing
system event by itself does not trigger that warning.

Feedback failures remain visible in the existing retry/end-without-feedback flow.
A history page can still display the transcript if saved feedback is unavailable.
The migration also checks completion inside the database append lock, preventing
late writes after an end marker and making repeated End requests idempotent across
server instances.

## Instructor review through Supabase

A restricted [administrative dashboard](admin-dashboard.md) now provides approval
and cross-learner session review for its configured account. Classes and additional
instructor roles remain deferred. The instructor can review records through their own approved Supabase
project access. Project access is broader than a learner-history permission;
assign it deliberately rather than sharing an account or an API key.

In the Table Editor, use `practice_transcripts` for conversations and
`practice_feedback` for reports. Filter either table by `owner_id` or `session_id`.
To inspect both together, this read-only query can be run in the SQL Editor:

```sql
select
  t.session_id,
  t.owner_id,
  t.data ->> 'name' as session_name,
  t.data ->> 'personaName' as virtual_client,
  t.created_at,
  t.data ->> 'endedAt' as ended_at,
  f.transcript_entry_count as assessed_entries,
  f.data -> 'report' as feedback
from public.practice_transcripts t
left join lateral (
  select data, transcript_entry_count
  from public.practice_feedback
  where session_id = t.session_id and owner_id = t.owner_id
  order by transcript_entry_count desc, created_at desc
  limit 1
) f on true
order by t.updated_at desc;
```

## Boundaries

- Owners are verified again on session-detail pages and transcript/download APIs.
  Foreign, missing, and ownerless sessions are inaccessible to learners.
- Saved feedback is validated before rendering. Reports include rubric/model/time
  provenance and evidence quotes; they are not manually edited through this UI.
- Transcript downloads contain conversations/events, not feedback reports. Feedback
  is available in the detail page and Supabase.
- Recorded voice turns are text, not audio recordings. Activity entries are partial
  context/actions, not a complete canvas or game replay.
- Duration is elapsed time between start and end, not measured active practice time.
- History does not resume, rename, delete, or retroactively grade sessions.

## Verification

`tests/session-history.test.ts` covers report persistence, snapshot caching,
concurrent saves, ownership, pagination, legacy/no-feedback states, malformed
reports, and feedback-read failure. Existing session/database/voice tests cover
transcript access, downloads, completion, and ordered appends. Unit tests use
isolated files or fake database adapters, not the production Supabase project.
The SQL migration still needs verification against a Supabase staging project
before production rollout.
