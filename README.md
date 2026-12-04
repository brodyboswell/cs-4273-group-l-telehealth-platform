# Virtual Client Telehealth Simulation Platform

**CS 4273 Capstone Design Project, Fall 2026 · Group L**

A prototype for social work students and early-career therapists to practice interviewing a virtual client and use interactive activities inside a simulated telehealth room.

## Run locally

Use Node.js 22 or newer and npm:

```bash
npm ci
cp .env.example .env.local
# Configure Supabase as described below, then:
npm run dev
```

Open [localhost:3000](http://localhost:3000). The app opens `/login`; signing in opens `/sessions/new` to start a practice session.

Development output lives in `.next-dev`; production builds use `.next`. This keeps `npm run build` from overwriting chunks used by a running development server. If a browser was open during a server restart, reload the page to load the current chunks.

## Supabase setup

1. Create a project at [Supabase](https://supabase.com/dashboard). Keep its database password private; this app does not need it for authentication.
2. In the project's **Connect** dialog, copy the project URL and **publishable** key into `.env.local`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

3. Apply `supabase/migrations/20261203010000_mentor_account_approval.sql` in the Supabase SQL Editor before deploying. It preserves access for existing users and makes new accounts pending by default.
4. Keep public signup disabled until this code is deployed and Vercel reports Ready. Then, under **Authentication → Sign In / Providers**, keep email/password enabled, turn **Confirm email** off, keep anonymous sign-in disabled, and enable **Allow new users to sign up**. No SMTP or email service is needed for registration.
5. Share `https://your-app.vercel.app/signup` with students and educators. They choose **I'm an educator** or **I'm a student**, create an account, and wait for instructor approval. The instructor opens **Table Editor → account_access**, finds the email, and changes **approved** to `true`.
6. Users select **Check approval** or log in again after approval; educators land on `/dashboard` and students on `/courses`. Practice pages, session logs, the educator workspace, and authenticated APIs require approval as well as login. Test with a new account before inviting students.
7. Keep the existing Supabase environment variables in Vercel. Deploy after applying the migration. Follow [the instructor approval guide](docs/mentor-approval.md) for complete setup, security boundaries, and instructor instructions.
8. Create the educator tables: in the Supabase dashboard open **SQL Editor → New query**, paste the contents of `supabase/migrations/20261201000000_educator_workspace.sql`, and choose **Run**. It is safe to run again. Until it runs, the educator dashboard, My Clients, roster, assignments, and grades pages show setup instructions instead of data.
9. Then run `supabase/migrations/20261204000000_classes.sql` the same way. It adds classes and join codes, assignment attempts, and student names: educators create a class under **Classes** and share its code, and students enter the code on their Courses page to see that class's assignments, practice sessions, and grades. The file is safe to rerun.
9. Password recovery: **Forgot password?** on the log-in form emails a code, and the user chooses a new password at `/reset-password` within 15 minutes. Under **Authentication → Emails → Templates → Reset Password**, show `{{ .Token }}` and no link (a link lets email scanners use up the code). This needs Supabase email delivery; the built-in sender only reaches project team members and allows a few emails per hour.

### Educator workspace

On their first log-in, educators enter a title, first name, and last name at `/welcome`; the account menu then shows that name, and **Settings** (`/settings`) changes it or the account password (the current password is required). Educators then land on `/dashboard`, which offers **Create a practice session** and **View students**. Creating a session builds a virtual client that can be saved to **My Clients** (`/clients`) or tested first; ending a test offers to save it. Saved clients can be tested, edited, duplicated, deleted, or assigned. Under **Classes** (`/classes`), educators create a class and share its code. They can rename the class, make a new code, close joining, archive or delete the class, and remove students. Students join the roster (`/students`) only by entering a code, and every roster includes one test student. Assignments (`/assignments`) give a client to a class's students, with a due date, a number of attempts (1–10), and whether the latest or the highest grade counts. On **Grades** (`/grades`), educators open each attempt, read the student's transcript and saved AI feedback, and enter rubric grades by hand. Students land on `/courses`, which shows:
- their classes
- a "Due soon" list
- free practice with the default client

Each class page lists that class's assignments, attempts, and grades. Students set their name, which educators then see, and their password at `/courses/settings`. Data lives in Supabase tables with row-level security limiting each educator to their own rows and each student to classes they joined. Automatic grading into the gradebook is not implemented yet.

### Administrative dashboard

The configured `devacc@example.com` account can use **Account → Administration**
to approve registrations and review learner sessions/feedback. Access checks both
its fixed Supabase User UID and email on the server; no password is stored in code.
Apply `20261203020000_admin_account_approval.sql` after the account-approval
migration before deploying. See [dashboard setup and permissions](docs/admin-dashboard.md).

### Practice sessions and account

After login, optionally name your session and choose **Start practice session**. The app opens a distinct `/practice/<sessionId>` URL and keeps the same conversation while you move between activities.

The **Account** menu provides **Session logs** and **Sign out**. Learners can browse their own sessions, read conversations and saved feedback, and download transcripts. The existing end-session feedback dialog saves its report in server storage modes; finishing returns to setup while keeping you signed in. See [session history setup and instructor review](docs/session-logs.md).

On Vercel, set `PRACTICE_STORAGE=supabase` for persistent history and voice (apply the ordered migrations in `supabase/migrations` and configure the server-only `SUPABASE_SECRET_KEY`). Without a storage setting, Vercel uses browser mode: the active conversation stays in `sessionStorage` for the current tab, including across refreshes. No transcript files or database tables are required. Closing the tab clears that temporary conversation; opening a session URL in another tab does not restore it. Activity canvases and game state are still local to their components.

Local development retains the existing JSON-file store in `data/transcripts` (or `TRANSCRIPT_DIR`) for development and API tests. Set `PRACTICE_STORAGE=browser` locally to test the hosted behavior. `PRACTICE_STORAGE=file` explicitly selects file mode and requires a writable persistent directory. Browser snapshots are temporary conversation context, not authoritative research or grading records.

The instructor approves self-reported email addresses manually; disabling confirmation does not verify email ownership. Forgotten-password recovery still needs working email delivery and is not added by this flow.

The integration uses cookie-based browser/server clients and Next.js 15 middleware for session refresh. Missing configuration blocks access. Authentication alone needs no secret key; Supabase transcript/feedback storage uses a server-only secret key. Supabase's built-in email service has recipient restrictions and rate limits; configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) if automatic authentication emails are needed. See [Supabase's SSR guide](https://supabase.com/docs/guides/auth/server-side/creating-a-client).

### Database and instructor access

Supabase storage uses `practice_transcripts` for conversations and `practice_feedback` for saved rubric reports. Both have RLS enabled and no browser access policies. Server code uses `lib/supabase/admin.ts`; application pages and APIs enforce learner ownership before reading private records. The configured administrator can review logs in the app; approved Supabase project members can also review them in the dashboard. The restricted administrative dashboard supports approvals and session review; class membership and additional instructor roles are deferred.

Local file-mode transcripts remain supported; legacy ownerless logs cannot be claimed through the app. Browser-only conversations are temporary and cannot be recovered into session history. Do not use editable user metadata to grant future instructor/admin permissions.

## Current features

- **Room:** Click the illustrated whiteboard, feelings chart, or chessboard to open an activity. Drag the objects to rearrange them; arrow keys move a focused object.
- **Whiteboard:** Draw, erase, move objects, write text, and create shapes with labeled tools, ink colors, line sizes, undo, and redo. Excalidraw loads only in the browser.
- **Feelings:** Select one of twelve feelings or draw over the board. Drawings have ink colors, undo, and clear controls.
- **Chess:** Two players on the same device can click or drag pieces to legal destinations. Includes promotion, game-over detection, move history, undo, and reset.
- **Chat:** Talk to Jacob using an offline mock or a configured Anthropic/OpenAI provider. Supabase and local file modes retain ordered transcripts, session history, downloads, and generated feedback. Browser mode keeps temporary conversations in the current tab.

Feelings drawings, whiteboard scenes, and chess games are local activity state and reset when leaving their routes. Room positions persist while the shared session shell stays mounted. Settings, snapshot, and remote client control are prototype UI placeholders. End session returns to setup; sign-out is available in Account.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

Application regression tests use Node's test runner with `tsx`. They create isolated temporary transcripts and mock provider requests, so they never call paid providers or modify saved practice sessions. The first production build needs network access for the existing Google Fonts setup.

The original Python, JavaScript, and TypeScript exercises remain under `unit-tests/`. With Python 3 installed, run:

```bash
npm ci --prefix unit-tests/typescript
npm run test:exercises
```

## Stack and layout

Next.js 15 App Router, React 19, TypeScript, Tailwind CSS, Excalidraw, and chess.js.

| Directory | Purpose |
|---|---|
| `app/` | Pages, layouts, and chat/transcript API routes |
| `components/activities/` | Room, feelings, whiteboard, and chess UI |
| `components/session/` | Shared header, participants, and toolbar |
| `components/chat/` | Chat interface |
| `lib/chat/` | Persona, provider requests, validation, and transcript storage |
| `tests/` | Application regression tests |
| `unit-tests/` | Original cross-stack exercises |
| `public/` | Participant avatars and room artwork |
| `docs/` | API details, architecture, artwork provenance, and original UI references |

## Chat setup and limits

Copy `.env.example` to `.env.local` and configure a provider key if needed. With no key, chat uses deterministic canned replies. See [the chat API documentation](docs/chat-api.md) for configuration, endpoints, and transcript details.

The current chat uses a placeholder persona and unconstrained LLM replies, not the planned deterministic dialogue tree. Practice pages and APIs require Supabase login, and transcript access is limited to the owning user. File storage is intended for a local prototype; it does not persist on serverless hosts. Locks serialize requests only within one server process.

## Planned work

- Research-approved scenarios and a deterministic dialogue tree.
- Class membership and additional instructor roles for session review.
- Ordered activity logs and replay, separate from the canvas renderer.
- Remote collaboration and research review of rubric-based feedback.
