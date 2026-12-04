# AGENTS.md
> Last updated: 2026-11-12

## Project Overview

**What this is:**
An interactive mock-telehealth training platform for social work students and early-career therapists. Learners practice clinical interviewing with a deterministic virtual client, structured activities, and auditable session feedback.

**Status:** Prototype

**How to run locally:**
```bash
npm install
npm run dev
```

Configure Supabase using `.env.example` and README.md. Open `http://localhost:3000`; the app redirects to `/login`.

**Tests and checks:**
```bash
npm run lint
npm run typecheck
npm test
npm run build
```

The repository also contains the original cross-stack unit-test exercises under `unit-tests/`.

---

## Architecture

**High-level design:**
The current app is a Next.js 15 App Router prototype using React 19 and Tailwind CSS. The shared practice shell owns one persistent chat panel and an activity bridge. The active activity registers a validated state snapshot and provider-neutral tool definitions; the server registry adds activity context to the LLM request, validates returned actions, and stores them in the transcript. The welcome room and activity routes render beside chat on larger screens; chat expands from a right-edge tab on narrow screens. The whiteboard keeps Excalidraw for learner marks and exposes a bounded SVG action for the virtual client. The server and browser apply the allow-list sanitizer; accepted client SVG is added as one undoable Excalidraw image that replaces the current scene. Future collaboration and audit persistence should remain separate from the canvas renderer so whiteboard actions can be associated with a telehealth session log.

```
[Practice room shell] -> [Activity route] -> [Whiteboard client editor]
                      -> [Activity bridge] -> [Server activity registry]
                      -> [Persistent chat] -> [Transcript API + LLM tools]
                      -> [Future session operation log]
                      -> [Future collaboration service]
```

**Directory structure:**
```text
app/                         # Next.js routes and layouts
app/practice/whiteboard/     # Whiteboard activity route
components/activities/       # Activity-specific UI
components/chat/             # Persistent conversation panel
components/session/          # Shared session shell, header, cameras, toolbar
lib/activities/              # Activity definitions, validation, tools, and registry
app/(educator)/              # Educator dashboard, My Clients, roster, assignments, grades
components/educator/         # Educator workspace UI
lib/educator/                # Educator validation, Supabase queries, and server actions
supabase/migrations/         # SQL to run in the Supabase SQL Editor
docs/                        # Architecture and UI prototype references
unit-tests/                  # Cross-stack unit-test exercises
public/                      # Static images and avatars
voice-agent/                 # Separate Python process: realtime voice AI (LiveKit Agents)
```

**Key dependencies:**
| Library | Version | Why it's here |
|---|---|---|
| Next.js | 15.x | App Router and application shell |
| React | 19.x | UI components |
| Tailwind CSS | 3.x | Existing visual system |
| Excalidraw | 0.18.1 | Drop-in client-side whiteboard editor |
| livekit-client / livekit-server-sdk | 2.x | Browser realtime voice connection + server-side join tokens |
| livekit-agents (Python, `voice-agent/`) | 1.8.x | Realtime voice agent framework (instructor-provided open source) |

---

## Coding Conventions

**Language(s):** TypeScript, React, Next.js App Router

**Naming:**
- Files and directories use the existing PascalCase component convention and lowercase route convention.
- Components use PascalCase.
- Variables and functions use descriptive camelCase names.
- Constants use descriptive `UPPER_SNAKE_CASE` names where appropriate.

**Comments:**
- Explain why a non-obvious integration or security decision exists.
- Keep comments short and avoid narrating obvious JSX.

**Error handling:**
- Surface connection and loading failures to the user with human-readable states.
- Do not silently discard whiteboard synchronization failures once collaboration is added.

**Testing:**
- Run a production build after UI/library integration changes.
- Add unit tests for whiteboard state/operation handling before adding persistence.
- Add browser-level tests for drawing, text, erasing, and route loading when test infrastructure is established.

---

## Domain Expert Context

**Active persona:** Senior full-stack product engineer for privacy-sensitive clinical education software.

**Domain vocabulary:**
- **Practice session:** A simulated clinical interview between the learner and the virtual client.
- **Activity tool:** An interactive exercise such as chat, feelings check-in, whiteboard, or chess.
- **Session log:** Ordered record of learner inputs, client outputs, state transitions, and tool actions used for rubric evaluation.
- **Simulator:** The deterministic virtual-client system; it should not generate unconstrained clinical dialogue or unlogged tool actions.

**Key domain constraints:**
- Preserve the existing visual session shell and activity navigation.
- Treat whiteboard actions as session data that will eventually need ordering, attribution, replay, and rubric evaluation.
- Keep activity-specific state parsers, context descriptions, tool schemas, and action parsers in activity definitions; do not add activity-specific branches to provider adapters.
- Validate activity snapshots and tool inputs on the server. Record tool actions and rejected calls in the session transcript before applying accepted actions in the browser.
- Do not claim HIPAA compliance from the UI implementation alone; avoid sending sensitive data to unreviewed third-party services.
- Keep the renderer replaceable by separating canvas state from future collaboration/audit operations.

**Preferred libraries/tools and why:**
- Excalidraw — provides drawing, text, erasing, selection, undo, and export without requiring a custom canvas editor for the prototype.
- Zod — planned for validating whiteboard operations at the application boundary.
- A self-hosted WebSocket room service — planned for authenticated session collaboration and ordered operation delivery.

---

## Decisions & Gotchas Log

*Append-only. Add new entries at the top.*

**2026-12-04 — Free practice ends cleanly and includes a room tour**
Context: Ending free practice could show "your assignment couldn't be marked complete" because the end route asked the database to complete an attempt for every student session. Free practice should also teach students how the practice room works.
Decision: The end route skips assignment completion when the ended transcript has no `client`, since students only create client-less sessions for free practice. If `complete_assignment_session` fails, `isAssignmentSession` (in `lib/student/server.ts`) checks `assignment_attempts`; the error is shown only when an attempt is linked to the session, so a site without the classes migration also ends cleanly. The practice layout passes `studentSession`, and `SessionShell` treats a student session without a client as free practice. That session opens `PracticeTour` automatically once per session (sessionStorage `practice-tour-shown:<sessionId>`), and a Tour toolbar button replays it. The tour highlights elements marked with `data-tour` (client camera, chat, Voice/Text, room activities, Client control, End session, Tour), centers its card when a target isn't on screen, and skips the Voice/Text step in browser storage mode.
Rationale: Free practice has no attempt to turn in, so a database failure there shouldn't block ending it. Keeping the targets as `data-tour` attributes leaves the room components unchanged apart from one attribute each.
Gotcha: In browser storage mode the server can't read the transcript when ending, so a student's session there still relies on the attempt lookup. Rename or move a `data-tour` attribute together with its step in `PracticeTour.tsx`, or that step falls back to a centered card.

**2026-12-04 — First-login profile with optional gender for both roles**
Context: Students should give their name when they first log in, and educators should see each student's name and gender. Gender is optional and can be changed in Settings, for both roles.
Decision: `lib/auth/profile.ts` adds an optional `gender` (`PERSON_GENDERS`: Woman, Man, Non-binary, Prefer not to say) to both profiles, stored in `user_metadata.gender`; a blank value saves as null. `/welcome` now serves both roles: students enter a first and last name, and educators also pick a title. The courses and sessions layouts send students without a name to `/welcome`, the same way educator pages already did. Students edit their profile at `/courses/settings`. `refresh_my_roster_name` now also copies the gender into `roster_students.student_gender`. It runs when a student joins a class and whenever they save their profile. The roster, the class member list, grades, and `/review` show it.
Rationale: One first-login page and one set of validation rules for both roles. Educators see only what the student entered, and only for students in their classes.
Gotcha:
- Rerun the classes migration to add `student_gender`.
- Names and genders are owner-editable `user_metadata` and are display-only.
- An unrecognized stored gender reads as not set rather than blocking the profile.
- Practice rooms still don't force the prompt.

**2026-12-04 — Classes with join codes and a student Courses page**
Context: Educators need to group students into classes, and students need to see their assignments, practice sessions, and grades instead of the sample class-code page.
Decision: `supabase/migrations/20261204000000_classes.sql` adds:
- `classes`, with a 6-character code from `CLASS_CODE_ALPHABET` (no 0/O/1/I/L), plus `joining_open` and `archived_at`.
- `class_members`.
- `roster_students.user_id` and `student_name`.
- `assignments.class_id`, `max_attempts` (1–10), and `grade_policy` (`latest` or `highest`).
- `assignment_attempts`: one row per try, holding the session ID, completion time, and grade. Older grades on `assignment_students` move into attempt 1, and those columns are no longer written.

Students get select-only row-level security on their own rows through `my_roster_student_ids()`. Every student write goes through a security-definer function:
- `join_class` returns `joined`, `already_member`, or `closed`.
- `start_assignment_session` reuses an unfinished attempt (so "Start over" doesn't use up an attempt), otherwise adds the next one. It returns `no_attempts_left` or `archived` when it can't.
- `complete_assignment_session`.
- `refresh_my_roster_name` copies the student's Settings name onto their roster rows.

Educators can't set `roster_students.user_id`, and adding students by email is gone, so students join only with a code. `countedAttempt` picks the grade that counts: the latest finished attempt, or the best fully graded one. Educators grade each attempt on `/grades`. Only the test student can get a grade without a session.

Educators open a student's transcript and saved AI feedback at `/review/[sessionId]` (download: `/api/educator/transcripts/[sessionId]`). `lib/educator/transcripts.ts` checks two things: the attempt is the educator's (row-level security), and the transcript owner is the student account linked to that roster row.

Class management lives in `lib/educator/classActions.ts`: rename, a new code, close joining, archive (closes joining, blocks new assignments and attempts), delete (refused when the class has assignments), and removing a member.

Students land on `/courses`, which shows:
- a "Due soon" list: unfinished work due within 7 days or overdue, based on the browser's local date
- a prompt to add their name
- free practice with the default persona (`practice: true`, not linked to any assignment)

Students set their name and password at `/courses/settings`. `POST /api/sessions` takes the client from the assignment, not the request, and checks archive status and remaining attempts before creating the transcript.
Rationale: Students only see data they opted into by entering a code. Attempts keep every try reviewable, while the educator decides which grade counts.
Gotcha:
- Run the migration after the educator workspace and approval migrations. It is safe to rerun, including over an earlier draft.
- `assignment_attempts` deliberately has no foreign key to `assignment_students`. With one, PostgREST sees two paths between `assignments` and `assignment_students` and refuses to embed them.
- Roles and student names are owner-editable `user_metadata`, so names are display-only.
- Joining isn't rate-limited.
- Removing a member keeps their `assignment_students` rows, but students only see assignments through classes they belong to.
- Lowering `max_attempts` below what a student already used keeps those attempts but blocks new ones.
- Review links are hidden in browser storage mode, where there are no server transcripts.

**2026-12-03 — Merge roles and the educator workspace with instructor approval**
Context: Main added instructor approval (`account_access`), an administrator dashboard, invitations, and session history while this branch added educator/student roles, the educator workspace, profiles, and password reset.
Decision: Middleware checks, in order: signed in, administrator for `/admin`, approval (redirecting to `/account/pending`), then role (students stay on `/class-code`; educators are kept off it). `/account/pending`, `/auth/set-password`, and `/reset-password` work before approval. `/signup` shows the educator/student chooser when no `?role=` is given, because the shared registration link has none; `registerAccount` stores the chosen role. Email-link callbacks go to `/account/pending`, which forwards approved users to their role's home; recovery links still go to `/reset-password`. `auth.getUser()` returns approved users only, with `user_metadata` for roles and profiles. `educatorContext()` also requires approval, because server actions can be posted to public routes. Manual grades follow main's rubric (1–5 per skill, `objective` and level `criterion` text) instead of the earlier 0–3 scale.
Rationale: Approval gates every role, so registering as an educator cannot reach the educator workspace or student data without instructor approval.
Gotcha: Roles are still owner-editable `user_metadata`. An approved student could switch to educator; move roles to `app_metadata` or the approval table before educators can see student work. The entries below this one are interleaved from both branches and are not strictly in date order.

---

**2026-12-03 — Password reset by emailed code instead of link**
Context: Reset links failed for ou.edu addresses, likely because Microsoft 365 link scanning used up the one-time link before the user clicked it.
Decision: `/forgot-password` still calls `resetPasswordForEmail`, then asks for the emailed code. `verifyResetCodeAction` validates the code with `lib/auth/resetCode.ts` (6–10 digits; spaces and dashes are stripped), calls `verifyOtp({ type: "recovery" })` on the server client so session cookies are written, sets the existing recovery cookie, and redirects to `/reset-password`. The Supabase "Reset Password" email template must show `{{ .Token }}` and no link.
Rationale: Scanners cannot redeem a code, and the code works in any browser, so it no longer depends on the PKCE verifier cookie.
Gotcha: The link and the code are the same one-time token, so a template that also includes `{{ .ConfirmationURL }}` can still be used up by a scanner. The `/auth/callback` recovery branch remains for old emails.

---

**2026-12-03 — Forgot-password recovery for both roles**
Context: Students and educators who forget their password need to reset it without an administrator.
Decision: The log-in form links to `/forgot-password?role=…`, which calls `resetPasswordForEmail` from the browser with `/auth/callback` as the redirect. Supabase's PKCE verifier is marked as a recovery, so the callback reads `redirectType === "recovery"`, sets the httpOnly `practice_password_recovery` cookie (the user ID, 15 minutes), and redirects to `/reset-password`. That page and `resetPasswordAction` require the cookie to match the signed-in user, then update the password, clear the cookie, and send the user to their role's home. Middleware treats `/forgot-password` as public and lets every role open `/reset-password`.
Rationale: Reuses the callback URL already on Supabase's redirect allow-list. The marker stops `/reset-password` from bypassing the current-password check in Settings for an ordinary signed-in session.
Gotcha: Reset links work only in the browser that requested them, because the PKCE verifier is a cookie. Delivery needs Supabase email: the built-in sender only reaches project team members and is rate-limited. The marker is a UX guard, not a security boundary, because any session can already call Supabase `updateUser` unless "Secure password change" is enabled. auth-js omits `redirectType` from its types, so `lib/auth/server.ts` reads it defensively.

---

**2026-12-03 — Change password in Settings**
Context: Educators need to change their password from the Settings page.
Decision: `changePasswordAction` re-verifies the current password with `signInWithPassword` for the signed-in email, then calls `auth.updateUser({ password })`. `lib/auth/password.ts` holds the shared rules: 8 to 72 bytes, different from the current password, and confirmed.
Rationale: Requiring the current password stops an unattended signed-in browser from taking over the account, and the fresh sign-in also satisfies Supabase's "secure password change" reauthentication window.
Gotcha: This is a change for signed-in users, not "forgot password" recovery. Emailed reset links still need the SMTP setup and a recovery callback page. A failed re-check returns an error without clearing the session.

---

**2026-12-03 — Educator name and title profile**
Context: Educators should be addressed by name, set on first log-in and changeable later.
Decision: Store `title`, `first_name`, and `last_name` in Supabase `user_metadata`, validated by `lib/auth/profile.ts` (titles from `EDUCATOR_TITLES`, names up to 50 letters/spaces/apostrophes/hyphens/periods) and saved by `saveEducatorProfileAction`. The educator and `/sessions` layouts redirect educators without a complete profile to `/welcome`; `/settings` edits it. Layouts pass "Title First Last" to `AccountMenu` through `AccountNameProvider`, which falls back to "Account".
Rationale: No new table or migration, and the name is available wherever the user is already loaded.
Gotcha: `user_metadata` is owner-editable, so the name is display-only and must not be trusted for authorization. Practice rooms show the name but do not force the welcome prompt.

---

**2026-12-01 — Educator workspace in Supabase**
Context: Educators need a dashboard, saved clients, a student roster, assignments with due dates, and grades, and the data must be shared across devices.
Decision: Educators land on `/dashboard`. `/sessions/new` is "Create a practice session": step 1 saves the client to My Clients or tests it; ending a test of an unsaved client returns to `/sessions/new?tested=<id>` with a save prompt (the tested client is kept in this tab's sessionStorage by `lib/educator/testClient.ts`). My Clients (`/clients`) supports test, assign, edit, duplicate, and delete. `/students`, `/assignments`, and `/grades` share tabs. Data lives in four Supabase tables from `supabase/migrations/20261201000000_educator_workspace.sql` (`educator_clients`, `roster_students`, `assignments`, `assignment_students`) with row-level security on `educator_id = auth.uid()`; server actions in `lib/educator/actions.ts` validate every input with `lib/educator/validation.ts` and also check the educator role. Grades are entered by hand per rubric criterion (0–3) with optional feedback and stored as JSON with the rubric version.
Rationale: Uses the existing publishable key and user sessions, with no service-role key, while keeping each educator's data isolated in the database.
Gotcha: The migration must be run manually in the Supabase SQL Editor. Every roster gets one undeletable test student (`test.student@example.com`) the first time the roster loads. Assignments reference the live client, so editing a client changes it for existing assignments, and a client cannot be deleted while assigned. Students cannot see or complete assignments yet, so educators set statuses by hand. Automatic grading from the `grading-rubric-and-persona` branch should write to `assignment_students.scores`; stored scores ignore criteria the current rubric no longer has.

---

**2026-11-25 — Store and enforce educator/student roles**
Context: The landing-page-only role let students open educator pages, and confirmation links always opened session setup.
Decision: Signup stores `role` in Supabase `user_metadata`. Middleware keeps students on `/class-code` (403 for APIs) and sends educators away from it; the confirmation callback redirects by role. Accounts without a role are educators (`effectiveRole`); the student log in rejects them and the educator log in saves `role: "educator"`. Logging in through the other role's button shows an error and signs out.
Rationale: Enforces separate paths without a service-role key or new database tables.
Gotcha: `user_metadata` is editable by its owner, which is acceptable only while both roles are open to self-service signup. Move roles to `app_metadata` or a profiles table before educators can see student data. Changing an account's role currently requires the Supabase dashboard.

---

**2026-11-25 — Separate educator and student log-in paths**
Context: The login screen needs distinct entry points for educators and students before classes exist.
Decision: `/login` without a role shows "Log in as an educator" and "Log in as a student" buttons that open the same Supabase form at `/login?role=…`. `signIn` redirects educators to `/sessions/new` and students to `/class-code`, a sample authenticated page whose form never submits a code. Signup links keep the selected role.
Rationale: Gives each audience its own path without adding role storage before the class model is designed.
Gotcha: The role is a landing-page choice only; it is not stored on the account or enforced, so a student can still open `/sessions/new`. Email confirmation links still land on `/sessions/new` for everyone.

---

**2026-12-03 — Restore functional client control**
Context: The user clarified that JP's functional client-control work should remain visible after the merge.
Decision: Restore JP's toolbar toggle and its ClientOpening controller binding. Preserve voice defaults and the Chat side-panel callback; other removed toolbar items remain absent.
Rationale: The toggle now enables and disables real client-initiated activity opening rather than serving as a placeholder. This supersedes the prior decision to hide it.

---

**2026-12-03 — Combine client-opening and session interface changes**
Context: Main added client-initiated activity opening while the session interface branch changed voice defaults and toolbar navigation.
Decision: Preserve ClientOpeningProvider and opening-event/follow-up state alongside voice-mode refresh state and the onOpenChat toolbar callback. Background transcript refresh waits for opening-event writes. Keep the removed toolbar controls hidden, with the existing opening controller default enabled.
Rationale: Retains both activity-opening behavior and the updated session interface without restoring removed placeholder controls.

---

**2026-12-03 — Default voice and keep chat beside activities**
Context: Voice and text should continue the same conversation, and Chat should open beside the current activity.
Decision: Default server-backed sessions to Voice with an automatic connection attempt, reload saved history on mode changes, disconnect and release the microphone in Text, and change the toolbar Chat control to open the drawer without navigation. Legacy full-screen chat URLs redirect to the welcome room. Guard cancelled connection attempts and late room events.
Rationale: Keeps activities visible and prevents hidden voice capture while typing, using the existing shared transcript and agent priming.
Gotcha: Browsers may require microphone permission or a retry gesture. Spoken turns are saved asynchronously by the agent, and production speech requires a healthy separately hosted agent. Browser-only storage remains text-only.

---

**2026-12-03 — Use instructor terminology**
Context: The project uses instructor as the name for the person who approves learner access.
Decision: Use instructor in application messages, current documentation, and test descriptions. Existing migration filenames, documentation URLs, and historical decision entries remain stable.
Rationale: Keeps terminology consistent without changing applied migration identity or historical records.

---

**2026-12-03 — Edit account approval from the dashboard**
Context: The administrator needs to withdraw and restore practice access and share registration instructions.
Decision: Add boolean-only, same-origin administrator PATCH updates for account approval, confirmation before removal, a self-removal guard, and a copyable reusable production signup link.
Rationale: Reuses the existing approval gate and database grants without deleting accounts or saved sessions.
Gotcha: Withdrawal blocks subsequent authenticated practice requests and new voice tokens; an active LiveKit call must be ended separately. Approval changes are not separately audit-logged.

---

**2026-12-03 — Isolate unsupported admin session records**
Context: Production `/admin/sessions` failed because the list eagerly validated every complete transcript and one unsupported/invalid record threw for the entire page.
Decision: Build administrative list summaries from stable table metadata, mark unsupported records for review, and retain strict validation when opening/downloading a transcript. Verify JSON/table session and owner identity. Show a specific review notice for unreadable records and a clearer empty pending-account state with a link to all accounts.
Rationale: One old record must not hide valid sessions or silently disappear; no unvalidated content is treated as a current transcript.
Gotcha: This does not repair stored data or require a database migration. Project administrators must inspect flagged records before deciding whether a format migration is appropriate.

---

**2026-12-03 — Restricted administrative dashboard**
Context: The user wants account approvals and learner session review accessible only to the existing devacc@example.com account.
Decision: Add `/admin` with account search/status filters, approval buttons, paginated cross-learner session review, and separate administrator transcript downloads. Pin authorization to the user-supplied UID `72b2f935-30da-48ab-a419-d1b8e114adc7` plus email and approval status. Check authorization in middleware and independently in pages/APIs before privileged database access. Reuse the learner session-record component without changing learner endpoint ownership rules.
Rationale: The administrator can approve learners and inspect saved feedback without handling database tools; email matching or user metadata alone cannot elevate an unverified signup. No administrator password is stored in code.
Gotcha: Apply `20261203020000_admin_account_approval.sql` after the approval migration. The server-only key performs approved-column updates; learner RLS remains read-only. Recreating/changing the configured account's identity removes access. Classes, broader roles, deletion, and revocation UI remain deferred.

---

**2026-12-03 — Shared registration with mentor approval**
Context: The mentor needs one reusable signup link and will approve students through Supabase. The team confirmed registration should skip email verification because no SMTP service is available.
Decision: Restore `/signup` as an access-request form and add `/account/pending`. The `account_access` table defaults new users to unapproved through an Auth trigger, while backfilling existing users as approved. Middleware and independent server API identity checks require approval; learner privileges allow only reading their own status. The mentor changes `approved` in Supabase's Table Editor. Login and legacy invitation callbacks route through the pending check.
Rationale: A reusable link is simple to distribute; knowing it or editing user metadata cannot grant practice access. No administrative dashboard, class roles, email service, or additional runtime key is required.
Gotcha: Apply `20261203010000_mentor_account_approval.sql` before deploying, enable public email/password registration, and disable Confirm email and anonymous sign-in in Supabase. Email addresses are self-reported; the mentor verifies identity before approval. End active voice calls separately when withdrawing an existing user's access. Earlier per-user invitation tooling remains optional and does not bypass approval.

---

**2026-12-03 — Manual invitations without SMTP**
Context: The team cannot configure an email-sending domain or university SMTP but needs to invite external students.
Decision: Add a local `npm run invite` administrator helper that reads server credentials from `.env.local`, calls Supabase's admin generate-link API with invite type, and prints a private link for the existing acceptance route. Administrators distribute each link themselves. Retain custom SMTP/template setup as an optional automatic-delivery path.
Rationale: No domain or email delivery integration is needed, while public registration remains disabled and no admin endpoint/key is exposed in the browser.
Gotcha: Real runs create invitations; tests and `--help` do not. Never commit/share keys or publish generated links. The invite acceptance routes must already be deployed. Supabase's dashboard Send invitation still needs working email delivery for external recipients.

---

**2026-12-03 — Invitation-only learner accounts**
Context: The team wants account creation and administration through Supabase dashboard invitations, while preserving app login, sign-out, and learner history.
Decision: Remove public signup UI/helper; old signup URLs redirect to login. Add a non-consuming invitation landing page, same-origin POST verification using Supabase's invite token type, and authenticated password setup. Keep legacy PKCE callbacks. Supply the Invite user email template and administrator setup guide.
Rationale: Administrators invite users without exposing an admin key or invitation-sending endpoint in the app. Explicit acceptance avoids consuming tokens during GET prefetches.
Gotcha: Disable public signups in Supabase Auth and configure the Invite user email template plus origin-only Site URL before sending invitations. Code changes alone do not enforce provider-side invite-only registration. Existing users and logs are preserved; this does not introduce class/admin roles.

---

**2026-12-03 — Learner session history and saved feedback**
Context: Learners need to revisit transcripts and their original end-session feedback; the mentor will review records through Supabase while class-based roles remain deferred.
Decision: Replace session-log placeholders with paginated owned history and read-only details/downloads. Save generated reports separately in `practice_feedback` (or a local feedback subdirectory), keyed by the exact transcript hash, with rubric/model/time provenance and the assessed entry boundary. Reuse the existing feedback body without changing the end-session dialog. Add a database completion guard so appends cannot cross the end marker on another server.
Rationale: Reopening a log does not regenerate feedback, activity events remain separate from rendering, and learner access remains owner-only.
Gotcha: Apply `20261203000000_saved_session_feedback.sql` after the transcript migration before deploying. Browser-only conversations and old unsaved reports cannot be recovered. Supabase project membership is broader than a log-review role; no in-app instructor/class permissions are introduced.

---

**2026-11-30 — Supabase transcript storage and hosted voice agent**
Context: The team wants voice on the Vercel site, where browser storage mode has no server transcript and the Python agent ran only on a laptop, reading and writing transcript files.
Decision: Add `PRACTICE_STORAGE=supabase`: `lib/chat/transcriptDb.ts` stores the same Transcript JSON in a `practice_transcripts` row (supabase/migrations/), with appends done atomically by the `append_practice_transcript_entry` function, using the server-only `SUPABASE_SECRET_KEY` (RLS on, no policies). The agent now reads and appends through `/api/voice/transcript` (`voice-agent/transcript_client.py`; `transcript_store.py` removed), so it can be hosted on LiveKit Cloud (`voice-agent/Dockerfile`). `LIVEKIT_AGENT_NAME` makes the token route dispatch calls to a named agent.
Rationale: Same transcriptStore API and Transcript shape in every mode, no learner data reachable with the publishable key, and one code path for local and hosted agents.
Gotcha: The secret key bypasses RLS; keep it server-only. Use different `LIVEKIT_AGENT_NAME`s for local and hosted agents on one LiveKit project. Old deployments treat `PRACTICE_STORAGE=supabase` as browser mode.

---

**2026-11-30 — Remove the custom persona's deleted risk-cue dependency**
Context: PR #47 emptied `RISK_CUES`, but the custom persona still dereferenced a missing self-harm cue at module load, breaking production page-data collection for `/api/chat`.
Decision: Remove the cue lookup and scripted cue from custom personas, apply the default persona's self-harm and violence content limits, and update the custom-persona regression test. Add root application lint, typecheck, tests, and production build to CI alongside the original exercises.
Rationale: Custom personas follow the revised content policy and can load without scripted risk cues; CI now checks the deployed application.
Gotcha: A non-null assertion on a lookup does not validate that the item exists at runtime.

---

**2026-11-16 — Voice agent on Supabase auth, explicit sessions and custom clients**
Context: Main added Supabase login (middleware returns 401 for `/api/*` without a user), explicit `/sessions/new` session IDs, learner-created clients and owner fields on transcripts. The Python voice agent has no user cookie and its transcript writer dropped unknown fields.
Decision: Agent-only routes live under `/api/voice/` (`persona`, `activity`, `action`); middleware skips the user check for them and each route requires the shared `VOICE_AGENT_SECRET` header. The persona comes from the session transcript (`personaForTranscript`), `/api/livekit-token` checks the logged-in user owns the session, and the agent never creates a transcript. `transcript_store.py` keeps every field it does not know and stops writing once `endedAt` is set. Voice is hidden in browser storage mode.
Rationale: Keeps per-learner authorization intact without giving the agent a Supabase account, and makes the voice client play the same character as text chat.
Gotcha: Set the same `VOICE_AGENT_SECRET` in `.env.local` and `voice-agent/.env`. Never let a Python write drop `ownerId`, or the learner loses access to their session.

---

**2026-11-13 — Learner-created virtual clients drive the chat persona**
Context: Learners can now define a client (name, gender, age 4–17, scenario, avatar) on the setup screen, and the virtual client must play that person consistently.
Decision: The start request sends the confirmed client, and the server validates it with `parseVirtualClient`, which requires an avatar from the gender's set and rejects unknown fields. The client is stored on the transcript as `client`, with persona ID `custom-client-v1`. `lib/chat/clientPersona.ts` holds a reviewable template with placeholders. It defines fixed identity facts, gender pronouns (a "Prefer not to say" client keeps gender private), age-band speech style, and explicit confused-correction rules for a wrong name, age, gender or pronouns, or scenario. The scenario is fenced and treated as background facts, never instructions. The chat route selects each session's persona with `personaForTranscript`. Sessions without a client keep Jacob. The practice room shows the client's avatar and name, and clicking the avatar opens a profile dialog.
Rationale: Keeps persona wording in one reviewable file, and keeps provider adapters persona-neutral.
Gotcha: Custom clients include only the shared self-harm cue; Jacob's anger cue names Carlos and is omitted. Rubric cue matching for custom scenarios needs research-team review. In browser mode the client comes from the untrusted sessionStorage snapshot; it is revalidated each turn but could be edited by the learner.

---

**2026-11-12 — Ship setup with deferred session logs**
Context: The user wants to push the intermission UI themselves and defer saved logs until later. Vercel cannot use the prototype's project-local JSON writes.
Decision: Session logs is a Coming soon page; transcript download controls are hidden. Vercel automatically uses browser sessionStorage for the active conversation. Start returns a temporary snapshot, chat validates its owner/session/persona and returns an updated snapshot, and End clears the tab's snapshot and returns to setup. Local file mode remains for development. PRACTICE_STORAGE=browser selects hosted behavior locally; file mode requires writable persistent storage.
Rationale: Keeps setup, chat, activity navigation, and account sign-out usable without introducing database infrastructure or unreliable serverless temporary files.
Gotcha: Browser snapshots are untrusted conversation context, not authoritative logs for grading or research. Database persistence and server-authoritative history remain deferred. Closing the tab discards its conversation; another tab cannot resume its URL. The user explicitly forbids committing or pushing for them.

---

**2026-11-12 — Separate development and production output**
Context: A local practice page failed in Next.js's chunk URL loader after development and production commands shared `.next` output.
Decision: Use `.next-dev` for the development-server phase and `.next` for production. Ignore both generated trees in Git and ESLint, and include both generated type directories in TypeScript.
Rationale: A production build must not replace the JavaScript chunks and manifests of a running development server.
Gotcha: Reload browser tabs after restarting development to discard their previous chunk mappings. Do not run multiple development servers against the same output directory.

---

**2026-11-12 — Explicit practice-session lifecycle and account logs**
Context: Automatically created chat IDs made session boundaries implicit, and End session signed the learner out.
Decision: Sign-in and confirmation now open `/sessions/new`. An authenticated, retry-safe start POST creates a named transcript; practice URLs include the session ID in `/practice/[sessionId]`. The shared shell consumes that ID across activities. Transcript GET and chat POST require existing owned sessions. End session records completion and returns to logs without signing out. A shared Account menu provides setup, session logs with transcript viewing/downloads, and sign-out.
Rationale: Makes each practice attempt explicit and independently reviewable before a future database migration, while preserving the room shell and activity tools.
Gotcha: Storage remains JSON files with process-local locks. Multi-instance persistence and full local activity-state recovery remain future work. Legacy owned transcripts remain readable; ownerless logs remain inaccessible through authenticated APIs. `/practice` redirects to setup, and the former activity URLs require an explicit session ID.

---

**2026-11-12 — Share activity context with the voice agent through the existing ActivityBridge**
Context: The mentor asked for the voice agent to understand the interactive activities, starting with Jacob reacting to the learner's feelings-chart selections, and suggested each student keep their own component behind a common interface.
Decision: Reuse `useActivityTools`/`ActivityBridge` and the activity registry as that interface. During a call, `VoicePanel` polls `capture()` every 500 ms and sends the snapshot on the LiveKit topic `telehealth.activity` when it changes (and again when the agent joins). The agent posts it to `POST /api/voice/activity`, which validates and describes it with the registry, and with `record: true` appends an `activity` transcript entry under the session lock. The agent adds that context to Jacob's instructions; for activities in `REACTIVE_ACTIVITIES` (only `feelings`) a learner change also triggers a short spoken reaction. Structured interaction records were chosen over periodic screenshots for precision, latency, cost, and to avoid sending the learner's whole screen to a third party; screenshots remain an option for whiteboard drawings.
Rationale: No activity-specific code in the voice path and no change to the bridge interface the activity components use; validation stays in one place.
Gotcha: Polling was chosen over adding a change subscription to the bridge to avoid touching every activity. Jacob has no activity tools in voice mode yet, so his instructions tell him not to claim actions. The agent now re-reads the transcript before each append, but the Python and Next.js processes still share no lock. Speech-to-text switched from `multi` to `en` after misrecognitions.

---

**2026-11-09 — Add self-service account creation**
Context: Dashboard-provisioned accounts can sign in, but learners need a way to register in the app.
Decision: Add `/signup` and a Create account link to login, reuse the account form with password confirmation, and call Supabase signup with the current origin's `/auth/callback`. Exchange the returned PKCE code server-side and redirect only to `/practice`; show a recoverable login error for invalid links.
Rationale: Email verification remains controlled by Supabase, and unconfirmed users receive no practice access. No user metadata grants elevated roles.
Gotcha: Enable signups and allow each environment's callback URL in Supabase. Keep the default `ConfirmationURL` email template and open confirmation links in the signup browser. The default email service restricts recipients; configure SMTP for broader use. Password recovery and instructor roles remain future work.

---

**2026-11-09 — Replace mock login with Supabase Auth**
Context: Practice routes and transcript APIs need authentication before adding database persistence.
Decision: Use `@supabase/ssr` browser/server clients, email/password login, real logout, and Next.js 15 middleware for cookie refresh. Verify identity server-side and gate each API independently. Record transcript owner IDs and enforce ownership for reads, listing, and chat updates.
Rationale: Establishes authentication and learner-level authorization while keeping reusable clients for future Supabase Postgres queries.
Gotcha: Configure the project URL/publishable key and provision a confirmed user before signing in. No service-role key is needed. Legacy ownerless transcripts cannot be claimed through the API. File storage and process-local locking remain until a separate database migration. Signup, password recovery, and instructor roles are not implemented.

---

**2026-10-28 — Realtime voice via LiveKit Agents, sharing the existing transcript**
Context: The mentor asked for a realtime voice AI agent (mic in, spoken client reply out) that writes to the same chat log as the Text tab, based on the open-source `livekit/agents` framework.
Decision: Add a `voice-agent/` Python process using LiveKit Agents with a LiveKit Cloud project. `voice-agent/transcript_store.py` mirrors `lib/chat/transcriptStore.ts` (same JSON shape and folder) so a session can move between Text and Voice. The agent fetches the persona from `GET /api/persona`; `POST /api/livekit-token` mints short-lived join tokens so the browser never sees `LIVEKIT_API_SECRET`. A Text/Voice toggle in `SessionShell` mounts `ChatPanel` and `VoicePanel` together so a call survives tab switches. STT/TTS use LiveKit Inference; the LLM stays Anthropic. See `docs/voice-agent.md`.
Rationale: One authoritative transcript per session regardless of mode, one persona definition, no extra LLM vendor.
Gotcha: `voice-agent/transcript_store.py` must be updated by hand if the transcript shape changes in `lib/chat/`. Running voice needs two processes (`npm run dev` and `python agent.py dev`).

---

**2026-11-06 — Animate client SVG strokes before image insertion**
Context: The client drawing appeared all at once when its Excalidraw image was inserted.
Decision: Show a temporary SVG overlay with sequential stroke and fill animations, then insert the unchanged sanitized SVG as the undoable Excalidraw image. Skip the animation when reduced motion is preferred.
Rationale: Gives the learner a draw-on effect while keeping active animation markup out of the saved whiteboard image.

---

**2026-11-05 — Sanitize and render virtual-client whiteboard SVG**
Context: The bounded SVG action was registered while sanitization and Excalidraw image insertion remained deferred.
Decision: Sanitize SVG at the server activity boundary and again before browser rendering. Insert it as a centered Excalidraw image that replaces the current scene and is captured as one undoable update.
Rationale: Only bounded static markup from the whiteboard allow-list reaches the renderer, and the client drawing follows the action's replace-board contract.

---

**2026-11-05 — Define virtual-client whiteboard actions as bounded SVG**
Context: The freehand stroke tool belonged to an earlier whiteboard design and did not match the SVG-based implementation plan.
Decision: Register `replace_whiteboard_with_svg` with a bounded SVG string and short `spokenText`; keep the shared activity bridge active while Excalidraw loads. Leave the SVG sanitizer as a fail-closed placeholder and defer client-side SVG insertion to section 6.4.
Rationale: Implements the activity contract and provider-facing schema without accepting or rendering untrusted SVG before the planned sanitizer exists.
Gotcha: Valid SVG tool calls are rejected until section 6.3 is implemented; the learner can still use Excalidraw directly.

---

**2026-10-26 — Derive Chess speech from the validated move**
Context: The client once said it would capture a pawn while its legal tool action advanced a pawn instead.
Decision: Remove freeform commentary from the Chess tool. After validating the move against the replayed position, derive the spoken line from chess.js move metadata and prefer that line over provider prose.
Rationale: The move narration now matches the accepted action for captures, ordinary moves, castling, promotion, check, and checkmate.

---

**2026-10-26 — Keep tool-only feelings responses visible and actionable**
Context: A provider can return a valid `select_mood` call without separate assistant text; requiring text before storing the action caused a 502 and prevented the feelings chart from updating.
Decision: When a validated activity action has no provider text, use its client-facing `commentary` or `rationale` field for the virtual-client transcript line.
Rationale: Tool-only responses remain auditable and dispatchable while the client still has a visible line in chat.

---

**2026-10-26 — Route chess turns through validated activity tools**
Context: Chess used a local random-move mock while the feelings chart was the only activity connected to the shared client tool flow.
Decision: Register chess as an activity with `play_chess_move`; reconstruct its position from legal move history and verify the FEN on the server; expose only the current legal move IDs; and request client turns through the shared chat bridge. Record nonverbal board events separately from learner speech, require one legal move on client turns, and use a minimum 400 ms visible think delay. The offline mock chooses the first legal option.
Rationale: Keeps provider adapters activity-neutral, makes every selected move auditable, and prevents stale or illegal actions from changing the board.
Gotcha: Each board turn carries a game ID and turn epoch for idempotency and stale-action checks. This does not add authentication or durable shared storage.

---

**2026-10-27 — Reject empty doodles clearly and use conversation context**
Context: A provider returned “Let me draw that for you” with an empty or missing stroke list, which the server correctly rejected before dispatch. The transcript hid system rejection entries from the learner, so the board appeared to ignore the request.
Decision: Add explicit array and coordinate bounds to the shared tool schema, instruct the client to draw a simple face or symbol when the learner names an emotion, clarify that conversation history supplies shared context, and show a generic learner-facing alert for rejected activity actions.
Rationale: Keep malformed model output from mutating Excalidraw while avoiding silent failures when a tool action is rejected.
Gotcha: Rejections remain server-logged without storing the raw invalid tool payload; the alert does not expose provider output or internal validation details.

---

**2026-10-26 — Route invited client doodles through the whiteboard activity tool**
Context: Learners may invite the virtual client to draw a simple situation on the Excalidraw whiteboard, and the action needs to remain reviewable in the session transcript.
Decision: Add `replace_whiteboard_with_doodle` with bounded normalized freehand strokes and an optional short caption. Validate the payload in the server activity registry, record accepted and rejected calls through the existing transcript flow, and apply accepted doodles to Excalidraw as one undoable scene replacement. The activity context instructs the client to draw only after a direct learner invitation; the offline mock does not produce doodles.
Rationale: Keeps provider adapters activity-neutral, avoids passing raw Excalidraw data or images through the model, and lets the learner undo the replacement.
Gotcha: The transcript stores the validated client doodle action, while learner-created board content and the complete canvas scene are not persisted or synchronized between participants.

---

**2026-10-22 — Pass active activity context and actions through shared chat**
Context: The virtual client needs to understand the activity beside chat and interact with it while keeping every action auditable.
Decision: Each activity registers its stable ID, serializable state, and action handler through `ActivityBridge`. A server-side activity registry validates the snapshot, generates activity context, and provides only that activity's tools to the provider. Provider tool calls are parsed into a shared format, validated by the activity definition, recorded in the transcript, and dispatched only to the activity instance that was active when the learner sent the message. A logged client-facing notice explains when tools become available.
Rationale: Adding an activity requires an activity definition and handler, without adding provider-specific activity logic to chat.
Gotcha: The whiteboard still needs its own tool definition and interaction tests; file-based transcripts and unauthenticated endpoints retain their existing prototype limits.

---

**2026-10-21 — Show persistent chat in the welcome room**
Context: The shared chat remained mounted but was hidden on `/practice`, leaving the main room without the conversation.
Decision: Use the same side chat layout for `/practice` as for activity routes, while keeping the welcome room's warm camera rail. The narrow-screen Chat tab applies there too.
Rationale: The therapist can begin and continue a conversation in the main room, then open an activity without losing the draft or chat state.

---

**2026-10-21 — Keep chat beside practice activities**
Context: Chat and the feelings, chess, and whiteboard activities were separate routes; navigating to an activity removed the conversation from view and remounted chat when returning.
Decision: Mount one `ChatPanel` in `SessionShell`. Show it full width on `/practice/chat` and in a right column on activity routes. At widths up to 700px, keep a right-edge Chat tab that expands the panel over the activity. Adapt the feelings grid to the activity pane width, and keep transcript downloads and New session in a compact Options menu.
Rationale: The learner can continue the same conversation while using an activity, and draft text and in-flight chat state survive route changes without duplicating the panel.
Gotcha: This is a layout and navigation change. Activity requests and structured client tool actions still need the session-operation adapter before they can be replayed or graded.

---

**2026-10-15 — Login UI placeholder (issue #24)**
Context: The app needs a login screen that a real auth backend can be connected to later.
Decision: Add `/login` (now the root redirect target) with a `LoginForm` that calls `signIn` in `lib/auth/mockAuth.ts` through typed `LoginCredentials`/`LoginResult`. The mock accepts any input and redirects to `/practice`. Inputs are uncontrolled, read only on submit, never logged or persisted, and the form is reset before navigating. The toolbar's End session button calls the mock `signOut` and replaces the route with `/login`.
Rationale: Swapping the mock for a real `signIn` implementation requires no UI changes; failure results and thrown errors already render human-readable messages.
Gotcha: `/practice` routes are not protected — there is no session or token yet. Add route protection (e.g. middleware) when the backend lands.

---

**2026-10-06 — Randomize mock chess moves**
Context: The initial move mock always selected the first legal option, so games repeated the same simplistic move pattern.
Decision: Select uniformly at random from the current legal move list; continue validating the choice against chess.js before applying it.
Rationale: Gives prototype games more variation while preserving legal-move enforcement.
Gotcha: Random selection is intentionally not strategic; use an LLM or chess engine for meaningful play.

---

**2026-10-06 — Mock virtual-client chess moves**
Context: ChessBoard supported local human moves through chess.js but had no client move request/response boundary.
Decision: Add typed chess move requests and validated `play_chess_move` actions behind a deterministic local mock. Let the learner choose a color, automatically request a client move on its turn, display a short inline client line, and undo a completed human/client turn as a pair.
Rationale: Exercises the same request/parse/apply boundary as FeelingsCheck while keeping legal move enforcement in chess.js and avoiding premature provider or browser-control integration.
Gotcha: Chess state and client utterances remain local to the activity and are not yet written to the session transcript. The mock picks the first legal move; replace its strategy when LLM-backed play is added.

---

**2026-10-01 — Repository cleanup and regression checks**
Context: Repository review found unused prototype code, per-pointer chess history recomputation, drawing redraw overhead, stale chat request races, and inconsistent transcript error handling.
Decision: Remove the unused annotation rail, old raster avatars, unused feeling prompts/persona registry, and unused toolbar spacing token. Cache chess derivations per position and use chess.js move/undo history directly. Batch feelings drawing updates by animation frame. Share chat validation, abort stale transcript loads, reconcile uncertain sends with the server log, validate stored/provider data, return consistent uncached JSON errors, and bound transcript archive reads. Add ESLint, typecheck, and isolated Node/tsx regression tests; explicitly scope Next.js file tracing to the repository.
Rationale: Reduces unnecessary work while preserving the session UI and activity behavior; regression checks cover ordered logs, corrupt files, storage failures, and provider parsing. Original exercises and design/artwork provenance remain in the repository. Patch updates and dependency overrides address pinned transitive advisories without replacing the framework or editor.
Gotcha: Transcript locks are process-local. Authentication and shared durable storage still require separate implementation before using multiple server instances.

---

**2026-10-01 — Child-friendly whiteboard controls and simpler avatars**
Context: The default editor's unlabeled tools, shortcut numbers, and canvas instructions were confusing; participant artwork needed a cleaner style.
Decision: Replace Excalidraw's advanced tool chrome with six labeled tools, ink swatches, and a line-size picker through its public imperative API. Start with drawing active and keep native undo/redo with visible labels. Scope editor CSS to the whiteboard; simplify the two existing avatar SVGs using consistent flat shapes and facial features.
Rationale: Keeps the editor's drawing, text, selection, erasing, and history behavior while making everyday controls easier to identify. No generated raster images or external avatar service is required.
Gotcha: The scoped chrome and history-label CSS depends on Excalidraw 0.18.1 class names; check desktop and mobile controls after upgrades.

---

**2026-10-01 — Restore the warm room and simplify activity chrome**
Context: Client feedback preferred the original comforting room illustration and a quieter interface, with a larger chessboard and obvious click affordances.
Decision: Use an edited original room background and transparent activity artwork instead of the flat SVG room. Keep object drag behavior, use pointer cursors on hover and grabbing only during a drag, and show activity labels on hover/focus. Remove static rapport/time and redundant activity text. Share consistent line icons and render chess pieces as SVG; size the board against its available container with responsive controls.
Rationale: Retains the original visual character and existing interactions while reducing clutter and making better use of screen space.

---

**2026-10-01 — Direct activity interaction and pointer dragging**
Context: The baked-in welcome-room image produced a browser drag ghost and only its labels were clickable.
Decision: Render the room and its three activity objects with code-native SVG. The objects open their routes on click and move within room bounds on pointer drag or arrow keys. Feelings supports an SVG drawing overlay, and chess pointer drops use the existing chess.js legal moves and promotion flow.
Rationale: Separate objects can move without leaving duplicate objects in a background image; pointer capture supports mouse, pen, and touch without native image dragging.
Gotcha: Room positions and feelings drawings are local component state, reset on route changes, and are not yet connected to the session audit log. The room illustration is recreated rather than the original flattened artwork.

---

**2026-09-28 — LLM-backed chat with a server-side transcript**
Context: The Chat activity was a placeholder; the virtual client needs to reply to the learner and every exchange must be logged.
Decision: `POST /api/chat` calls Anthropic or OpenAI with plain `fetch` (no SDK), keys only in `.env.local`, with a mock provider when no key is set. Each session is a JSON transcript in `data/transcripts/` (git-ignored), written through `lib/chat/transcriptStore.ts`. See `docs/chat-api.md`.
Rationale: The key never reaches the browser; LLM history is rebuilt from the stored transcript, so the log is authoritative; a per-session lock keeps `seq` strictly ordered.
Gotcha: This is unconstrained LLM dialogue, unlike the planned deterministic dialogue tree. Persona text in `lib/chat/persona.ts` is a placeholder pending research-team scenarios. File storage won't persist on serverless hosts, and the transcript endpoints have no auth yet.

---

**2026-09-21 — Use Excalidraw for the initial whiteboard**
Context: The repository had a visual-only whiteboard placeholder with a custom toolbar, while the feature requires drawing, typing, color selection, and erasing.
Decision: Embed `@excalidraw/excalidraw` in the existing `/practice/whiteboard` route using a client-only component.
Rationale: It provides a working whiteboard editor quickly and is compatible with the existing React/Next.js stack. The application will still need its own session-operation adapter for auditability and future real-time authorization.
Alternatives considered: React-Konva or Fabric.js would provide more renderer-level control but require implementing more editor behavior; tldraw has stronger built-in sync but requires a production license.

---

**2026-09-21 — Load Excalidraw client-side only**
Context: Next.js prerenders routes by default, while Excalidraw depends on browser canvas and DOM APIs.
Decision: Load the Excalidraw component with `next/dynamic` and `ssr: false`, and import its stylesheet from the client component.
Rationale: This keeps the existing App Router route buildable while retaining a lightweight loading state.
Gotcha: Production builds may also need network access for the existing Google Fonts setup; a sandboxed build can fail before reaching application code if `next/font` cannot download Inter.

---

**2026-09-21 — Preserve the custom session shell**
Context: The UI foundation defines a consistent header, camera rail, bottom toolbar, and activity layout.
Decision: Replace only the placeholder canvas area and toolbar behavior; keep the surrounding session chrome intact.
Rationale: The whiteboard should feel like an activity inside the telehealth practice room rather than a separate standalone application.

---

## Next Up

- [x] Replace the local chess move mock with the shared LLM-backed activity tool.
- [x] Add ordered chess activity events and client replies to the session transcript.
- [x] Register chess interactions through the activity tool bridge.
- [x] Register whiteboard interactions through the activity tool bridge.
- [x] Install `@excalidraw/excalidraw`.
- [x] Add a client-only Excalidraw wrapper compatible with Next.js SSR.
- [x] Replace the static whiteboard placeholder while preserving the session layout.
- [x] Add the first whiteboard interaction/audit adapter after the editor renders.
- [x] Validate whiteboard activity snapshots and reject unsupported fields.
- [x] Replace the stroke-based doodle tool with the bounded SVG action and spoken-text field.
- [x] Add SVG drawing guidance and register the whiteboard through the activity bridge while the editor loads.
- [x] Implement the allow-list SVG sanitizer from section 6.3.
- [x] Render sanitized client SVG as an Excalidraw image from section 6.4.
