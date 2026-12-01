# Developer Setup

Run the telehealth practice platform locally. Parts 1–2 required; rest optional.

## Prerequisites

- Node.js 22+ and npm
- Access to team Supabase project (ask an owner to invite you: **Project Settings → Team**)
- Voice only: Python 3.13, LiveKit Cloud access

## 1. Run the app

1. Install deps, create env file:

   ```bash
   npm ci
   cp .env.example .env.local
   ```

2. Add shared Supabase project to `.env.local`:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://pmfcjknbtbxqzkfsccfm.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

   Publishable key: Supabase dashboard (**Connect** dialog) or a teammate. Publishable key = safe to share. Secret key = not.

3. One-time team check: `http://localhost:3000/auth/callback` must be in **Authentication → URL Configuration → Redirect URLs**. Don't change **Site URL** (shared; stays the deployed URL).

4. Start dev server:

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) → redirects to `/login`.

5. Get an account (either):
   - **Dev account** (or `/login`): username `devacc@example.com`, ask a teammate for password.
   - **Create account** (or `/signup`): real email, password 8+ chars. Open confirmation link **in same browser** → signs you in, opens `/sessions/new`.

6. Log in → **Start practice session** on `/sessions/new`.

Without an LLM key: canned mock replies. Transcripts saved as JSON in `data/transcripts/`.

### Shared-project cautions

- Auth settings and accounts shared by whole team. Tell team before changing.
- Leave `PRACTICE_STORAGE` empty locally (file mode) unless testing [Supabase storage](#supabase-transcript-storage-optional).
- Never commit `.env.local` or `voice-agent/.env` (git-ignored).

## 2. Real AI replies in chat

Use team's shared LLM API key. Don't create your own key or account.

1. Get team API key from a teammate, privately. Never via public channel, issue, or commit.

2. Add to `.env.local`:

   ```dotenv
   ANTHROPIC_API_KEY=sk-ant-...
   ```

   - Note: it may be a different provider, not necessarily Anthropic. Ask teammate for the correct env var name,

3. Restart `npm run dev`, send a chat message. Non-mock reply means the key works.

Key billed to team per use. Keep only in `.env.local` and `voice-agent/.env`. Details: [docs/chat-api.md](docs/chat-api.md).

## 3. Realtime voice (optional)

Second process: Python agent in `voice-agent/`. Details: [docs/voice-agent.md](docs/voice-agent.md).

1. [LiveKit Cloud](https://cloud.livekit.io) → project → **Settings → API keys → Create key**. Copy WebSocket URL (`wss://...`), API key, API secret.

2. Generate shared secret:

   ```bash
   python3 -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

3. Add to `.env.local`:

   ```dotenv
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=API...
   LIVEKIT_API_SECRET=...
   VOICE_AGENT_SECRET=<generated secret>
   ```

4. Configure agent:

   ```bash
   cp voice-agent/.env.example voice-agent/.env
   ```

   Fill in: same 3 LiveKit values, same `VOICE_AGENT_SECRET`, team `ANTHROPIC_API_KEY` ([part 2](#2-real-ai-replies-in-chat)). Keep `NEXTJS_BASE_URL=http://localhost:3000`.

5. Shared LiveKit project? Set unique `LIVEKIT_AGENT_NAME` (e.g. `telehealth-voice-dev-<yourname>`), **same value in both** `.env.local` and `voice-agent/.env`. Otherwise agents answer each other's calls.

6. Second terminal (keep `npm run dev` running):

   ```bash
   cd voice-agent
   python3 -m venv .venv
   source .venv/bin/activate        # Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   python agent.py dev
   ```

7. In a practice session: chat panel → **Voice** tab → **Start voice session** → allow mic.

## Supabase transcript storage (optional)

Deployed site stores transcripts in Supabase `practice_transcripts` table. To test locally:

```dotenv
PRACTICE_STORAGE=supabase
SUPABASE_SECRET_KEY=sb_secret_...
```

- Table already exists. **Don't** re-run `supabase/migrations/20261130000000_practice_transcripts.sql`.
- Local sessions write to same table as deployed app.
- Secret key bypasses Row Level Security. Get privately from teammate; server-only; never commit.

## Checks

Before opening a PR:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

First build needs network (downloads Google Fonts).

## Troubleshooting

| Problem                                   | Fix                                                                                                                  |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Redirected to `/login` / API 401          | Log in. Check both Supabase values in `.env.local`, restart `npm run dev`.                                           |
| Confirmation link → login error           | Open link in signup browser. Confirm localhost callback allowed (step 1.3).                                          |
| Chunk load error after dev server restart | Reload tab.                                                                                                          |
| Voice tab missing                         | Hidden in browser storage mode. Leave `PRACTICE_STORAGE` empty or set `file`/`supabase`.                             |
| Voice agent never joins                   | Check agent terminal, matching `VOICE_AGENT_SECRET` + `LIVEKIT_AGENT_NAME` in both env files, `npm run dev` running. |
