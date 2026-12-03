# Shared registration link and instructor approval

The instructor shares one reusable link:

`https://cs-4273-group-l-telehealth-platform.vercel.app/signup`

Students register with their email and password, then see **Awaiting instructor
approval**. They cannot start practice sessions, use text/voice APIs, or view
session logs until approved. The restricted administrative account can approve users in
the app; approved Supabase project members can also use the Table Editor. No SMTP,
custom domain, email template, or invitation script is needed for registration.
See [administration](admin-dashboard.md) for dashboard setup.

## Deployment setup (developer, once)

1. Apply `supabase/migrations/20261203010000_mentor_account_approval.sql` in the
   Supabase SQL Editor **before deploying this code**. It creates `account_access`,
   registers an Auth trigger for new users, and grants learners read-only access
   to their own approval status. The migration preserves access for users already
   present when first applied; subsequent users default to pending. Rerunning it
   does not approve existing pending rows.
2. Keep **Allow new users to sign up** off while the old application is live.
   Leave **Send Email Hook** disabled. SMTP and email templates are unnecessary
   for shared-link registration.
3. Deploy the code and wait for the production deployment to be Ready. No new
   environment variables are required beyond the existing Supabase settings.
4. After the approval-gated code is live, open **Authentication → Sign In /
   Providers**. Keep email/password sign-in enabled, turn **Confirm email** off,
   keep anonymous sign-in disabled, and then enable **Allow new users to sign up**.
   Turning registration on before deployment would leave a window where the old
   app does not enforce instructor approval. These Auth settings are separate from SQL.
5. Test with a new, team-controlled email: register, verify practice pages/APIs
   are blocked, approve it in Supabase, and select **Check approval**. Verify
   normal login and sign-out afterward. Share the link with students only after
   this test passes.

If email confirmation is accidentally left enabled, registration reports that
confirmation is required rather than claiming the user has reached pending
approval. A missing/unavailable approval table blocks access; it never defaults
to allowing a user in.

## Instructor instructions

If you are using the configured administrative account, **Account → Administration**
provides pending approvals and session review. The Supabase instructions below remain
available to project administrators.

### Share registration

Send students the same `/signup` link by ordinary email. It can be reused and
forwarded; knowing the link does not grant practice access. Registration creates
an Auth account but does not approve it. Students can also register directly with
Supabase's public Auth API, but those accounts follow the same approval trigger.

### Approve a student

1. Sign in to the correct project at Supabase.
2. Open **Table Editor → account_access**.
3. Find the student by the **email** column.
4. Change **approved** from `false` to `true` and save the row. Leave `user_id`,
   `email`, and `created_at` unchanged.
5. Tell the student to select **Check approval** or log in again. No approval
   notification email is sent by the app.

The instructor needs their own approved Supabase project access, as for reviewing
session logs. Do not share a project password or API key with students.

Email addresses are self-reported because email verification is disabled. Confirm
the applicant is the intended student (for example against your class roster and
an independent conversation) before approving. Approval is permission to use the
app, not proof that the person controls the email address they entered.

### Access changes and existing users

- Existing accounts keep access when this migration is first applied. To require
  review for one, change its `approved` field to `false`.
- Setting `approved=false` blocks subsequent authenticated practice/log/API
  requests, including on existing login sessions. A voice call already dispatched
  uses a separate agent credential; end any active call separately when removing
  access. Approval is checked before issuing a new voice token.
- Do not delete Auth users to approve, reject, or resend access: deletion can
  cascade to their transcripts and feedback. Leave an unapproved account pending
  or use your project's separately agreed retention/deletion process.
- Forgotten-password recovery is not added here. Automatic recovery emails still
  require a functioning email service; do not assume they work without SMTP.

## Security and scope

Both middleware and server-side API identity checks require the server-controlled
`account_access.approved` value. User-editable metadata cannot grant approval.
RLS and table privileges permit a learner to select only their own status and
prohibit learner inserts, updates, and deletes. The Auth trigger runs as a database
owner and assigns pending status, including for direct signups and invitations.
Changes to an Auth email keep the approval row's email in sync without elevating
access. Approved learners still see only their own transcripts.

Legacy per-user invitations and password setup remain supported, but newly invited
users also need approval. The older local invitation helper is optional developer
tooling; it is not needed for the instructor's shared-link workflow.

Classes, additional instructor roles, notifications, and full user administration
are deferred. The restricted dashboard supports approval and session review.
