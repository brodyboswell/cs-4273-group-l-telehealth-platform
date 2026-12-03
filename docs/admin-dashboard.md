# Administrative dashboard

The approved, authenticated account `devacc@example.com` can open
**Account → Administration** or `/admin` to:

- Find accounts by email and filter Pending / Approved / All.
- Approve or remove a selected student's access.
- Copy the reusable student registration link.
- Open that student's sessions or browse all saved Supabase sessions.
- Read transcripts and saved feedback, with TXT/JSON transcript downloads.

The account is pinned to Supabase User UID
`72b2f935-30da-48ab-a419-d1b8e114adc7` **and** its email address. The password is
handled by normal Supabase authentication and is never stored in application code.
Another account using that email, an edited cookie, or user metadata claiming an
admin role cannot grant access. Deleting/recreating the account gives it a new UID
and does not preserve dashboard permission. Changing its email also removes access.
Its `account_access.approved` value must remain true.

## Setup

1. Apply existing transcript, feedback, and account-approval migrations first.
2. Apply `supabase/migrations/20261203020000_admin_account_approval.sql`. It grants
   the server role permission to update the approval column. Learners retain only
   read access to their own approval row and cannot approve themselves.
3. Keep the existing server-only `SUPABASE_SECRET_KEY` and public Supabase settings
   configured in Vercel. No additional environment variables are needed.
4. Deploy the changes. Sign in with the configured account and open
   **Account → Administration**.
5. Test that another approved learner cannot open `/admin`, call the approval API,
   or download another learner's transcript through an administrator endpoint.

No user accounts are created, passwords changed, or permissions applied to the live
project automatically by these source changes. Session review requires
`PRACTICE_STORAGE=supabase`. Account approval uses the existing `account_access`
table. No class system, additional administrator assignments, user deletion,
or password resets are added.

## Day-to-day approval

The default Accounts view shows pending registrations. Match the student's email
with the intended person, then select **Approve access**. The student can use
**Check approval** or sign in again. Since email verification is disabled, an email
address in the list is a self-reported address, not proof of identity. Approved
accounts move out of the pending list. The filter lets you review them afterward.

To remove access, filter for **Approved** or **All**, choose **Remove approval**,
and confirm. Saved sessions remain available for review. You can approve the
account again later. Your own administrator account cannot be unapproved from
this dashboard. Removal blocks subsequent authenticated practice requests and
new voice tokens; end any already-running voice call separately.

Use **Copy registration link** to share
`https://cs-4273-group-l-telehealth-platform.vercel.app/signup`. Students register
there and remain pending until approved. The same link works for every student.
No new migration is required for access removal if the setup above is complete.

Supabase Table Editor remains an alternative for approved project administrators.
The dashboard's account restriction does not automatically grant other instructor or
Supabase-project accounts in-app administrator access.

## Security boundaries

Middleware checks identity, administrator authorization, and account approval.
Every administrator page and mutation/download endpoint also independently checks
`auth.getAdminUser` before accessing privileged data. The client menu check is only
for navigation visibility. A forged menu or manually entered URL does not grant
access. Approval changes require a same-origin request and update only the
`approved` boolean for the selected user ID. The PATCH access endpoint rejects
self-removal and any additional fields. The existing approval POST remains
available. Repeated changes are idempotent. Responses are uncached.

Privileged database reads/writes use the server-only Supabase key. The existing
learner transcript APIs remain owner-only, including when the requester is the
administrator: cross-learner review uses separate administrator routes. Transcript
content and tool data are rendered as escaped text; SVG payloads are not executed.
Saved feedback is displayed without regrading. Unsupported/invalid transcript rows
remain listed using table metadata and are marked **Needs review**; they do not
prevent other sessions from loading. Opening one shows its session ID for project
administrator review, and transcript downloads remain blocked until the format
is supported. The dashboard does not rewrite or delete these records. Approval history/audit events are
not yet separately persisted; the current approval value is stored in Supabase.

## Verification

`tests/admin-dashboard.test.ts` covers fixed UID/email authorization, approval
status, metadata spoofing, middleware and direct-route denial, same-origin checks,
selected-account updates, filtering, session/feedback review, downloads, and the
unchanged owner restriction on learner endpoints. Tests use fake accounts and
mocked requests, not production credentials or learner records.
