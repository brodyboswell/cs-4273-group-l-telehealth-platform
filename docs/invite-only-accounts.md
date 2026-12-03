# Invitation-only accounts

Account invitations and user administration are managed in the Supabase dashboard.
The app provides login, invitation acceptance, initial password setup, sign-out,
and learner session history. It has no public registration form or invitation-
sending API. Existing `/signup` links redirect to `/login`.

## One-time Supabase setup

Deploy the invitation routes before sending invitations using the new template.
These Auth settings are dashboard configuration, not a SQL migration:

1. Open your Supabase project → **Authentication → Sign In / Providers** (the
   labels may appear as **Providers** or **User Signups**).
2. Keep email/password sign-in enabled. Turn **Allow new users to sign up** off.
   Hiding the app's signup form alone does not stop direct calls to Supabase Auth.
   Disable anonymous sign-in if it was separately enabled. Existing accounts can
   still log in; new users are added by an administrator.
3. Under **Authentication → URL Configuration**, set **Site URL** to the app's
   origin, without `/login` or another path:
   `https://cs-4273-group-l-telehealth-platform.vercel.app`.
4. Under **Authentication → Email Templates → Invite user**, replace the body
   with the contents of `supabase/templates/invite.html` and save it. Keep the
   literal `{{ .SiteURL }}` and `{{ .TokenHash }}` placeholders. This is the
   **Invite user** template, not **Confirm signup** or **Reset password**.
5. Send a test invitation to a team-controlled address and complete acceptance,
   password setup, sign-out, and email/password login. Supabase's default email
   service restricts recipients; configure SMTP if you need broader delivery.

For localhost development use a separate Supabase project with Site URL
`http://localhost:3000`, or temporarily adjust your test project's Site URL.
Because the invitation template intentionally targets `.SiteURL`, it sends
invitations to the configured deployment rather than arbitrary redirect targets.
The existing `/auth/callback` remains available for older PKCE confirmation links.

## Invite a learner

1. Open **Authentication → Users → Add user → Send invitation**.
2. Enter the learner's email address and send the invitation.
3. The learner opens the invitation email, clicks its link, then clicks
   **Accept invitation** on the app.
4. The app verifies the single-use token with Supabase using `type: invite` and
   creates the normal user session. The learner chooses a password and continues
   to session setup. Their next login uses that email address and password.

Inviting app users does not grant Supabase organization/project membership. Mentor
access to the Supabase project for reviewing logs is a separate administrator
operation. Account roles and class membership are not added by this flow.

## Existing users and troubleshooting

- Existing accounts, session ownership, and logs are unchanged. Disabling public
  signup does not delete existing accounts or revoke their sessions.
- Inviting an already-confirmed account may return an error. Have that user log
  in normally. Self-service password recovery is outside this change; manage
  recovery through your approved Supabase administrator process.
- Expired, reused, missing, or malformed invitations show a recoverable message
  directing the user to their instructor. Send a new invitation through Supabase
  when supported; do not delete an account to resend an invitation, because user
  deletion can cascade to its saved sessions.
- If password setup fails after acceptance, keep the setup page open and retry.
  The link has already been consumed, but the authenticated setup session remains.
- Old emails using the default fragment-token invitation URL are not handled by
  this new flow. Configure the template before sending new invitations.

## Implementation and verification

`/auth/invite` renders a form without verifying its token on GET. Same-origin
POST `/auth/invite/accept` verifies only invite tokens and redirects to the fixed
`/auth/set-password` path. GET prefetches/mail scanners do not consume the token.
Authentication pages use no-store responses and no-referrer headers. The password
page requires a verified session; password updates target only that session's user.
No service-role key or public account-creation endpoint is exposed to the browser.

`tests/auth.test.ts` checks signup redirects, invite verification type, route
access, same-origin acceptance, invalid/expired tokens, fixed redirects, password
validation, and authenticated password updates. Tests mock Supabase requests and
never send emails or change production accounts. A live test invitation is still
required after configuring the Supabase dashboard.

Official references:
- https://supabase.com/docs/guides/auth/users
- https://supabase.com/docs/guides/auth/auth-email-templates
- https://supabase.com/docs/reference/javascript/auth-updateuser
