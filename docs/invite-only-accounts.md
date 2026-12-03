# Registration and individual invitations

The project now uses a **shared registration link plus instructor approval**. Follow
[the instructor approval guide](mentor-approval.md) for current setup and day-to-day
instructions. The instructor does not need an invitation script or email service.
Public registration is enabled, email confirmation is disabled, and a database
approval gate controls all practice/session access.

The earlier per-user invitation routes and optional developer helper remain
available. They do not bypass approval: newly invited users are pending too.

## Optional developer-generated links

With `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SECRET_KEY` in the
git-ignored `.env.local`, a developer can run:

```bash
npm run invite -- student@example.com --site-url https://cs-4273-group-l-telehealth-platform.vercel.app
```

The helper calls Supabase's admin generate-link API with `type: invite` and prints
one private link without sending email. Send it only to the intended recipient.
The invitation routes must already be deployed. Never commit/share the secret key
or publish generated links. Already-registered users should log in normally;
do not delete users to resend invitations because deletion can remove their logs.

## Optional automatic invitation emails

Supabase's dashboard **Send invitation** needs working email delivery for external
students. Its default email service restricts recipients to project-team accounts.
To enable automatic delivery, configure custom SMTP, set the Auth Site URL to the
app origin without `/login`, and use `supabase/templates/invite.html` as the
**Invite user** email template. Keep **Send Email Hook** disabled unless you have
an actual delivery integration. Neither SMTP nor this template is needed for the
shared registration workflow.

## Legacy invitation acceptance

`/auth/invite` renders a non-consuming landing page. A same-origin POST verifies
the invite token and redirects to authenticated password setup. After choosing
a password, the user reaches the approval check. Expired/used links show an error
and do not grant practice access. Legacy PKCE callbacks also route through the
approval check. Old default fragment-token emails are not handled by these routes.

These invitations create app accounts, not Supabase project memberships. Instructor
project access for approving users/reviewing logs is a separate administrator task.

References:
- https://supabase.com/docs/reference/javascript/auth-admin-generatelink
- https://supabase.com/docs/guides/auth/users
- https://supabase.com/docs/guides/auth/auth-email-templates
