# Realtime Voice Agent

The Chat side panel defaults to **Voice** in server storage modes (Supabase or files).
It attempts to connect automatically; allow microphone access when the browser asks.
If permission or playback is blocked, use **Retry voice** or switch to **Text**.
Browser-only storage continues to use Text. In Voice mode the learner talks into
their microphone, the virtual client (**Jacob**) answers out loud, and both sides are written
into the *same* per-session transcript the Text tab uses — so switching tabs mid-session never
loses the conversation. Voice is powered by [LiveKit Agents](https://github.com/livekit/agents),
an open-source realtime-voice framework, running as a second local process alongside the Next.js
app.

## In-session controls

- **Chat** opens the side panel while keeping the current activity visible. On narrow screens it opens a drawer; Close or Escape dismisses it without stopping voice.
- **Text** disconnects voice and releases the microphone. Its conversation reloads from the same saved transcript. Spoken turns may take a moment to finish saving.
- **Voice** reloads the saved conversation and reconnects. **Pause voice** releases the microphone without ending the practice session; **Resume voice** reconnects.
- **Mute / Unmute** controls the microphone during a connected call. Activity navigation preserves the mounted call.
- Microphone permission and audio playback still depend on browser settings. This UI does not bypass permission prompts.

## How it fits together

```
Browser (VoicePanel)  --WebRTC via LiveKit Cloud-->  voice-agent/agent.py (Python, separate process)
      |                                                        |
      | POST /api/livekit-token {sessionId}                    | GET /api/voice/persona?sessionId=
      | (logged-in owner of the session only)                  | (x-voice-agent-secret header)
      v                                                        v
app/api/livekit-token/route.ts  (mints a short-lived join token)   app/api/voice/persona/route.ts
                                                                   app/api/voice/transcript/route.ts
                                                                     |  (read + append spoken turns)
                                                                     v
                                                  lib/chat/transcriptStore.ts — the SAME transcript
                                                  the Text tab uses: JSON files locally
                                                  (PRACTICE_STORAGE=file) or the Supabase
                                                  practice_transcripts table (=supabase)
```

The agent never reads or writes transcript storage itself (`voice-agent/transcript_client.py`
calls the app's API), so it runs the same on a laptop and hosted on LiveKit Cloud.

The practice session ID (from the URL, `/practice/<sessionId>`, created on `/sessions/new`) doubles
as the LiveKit room name, which is what ties the voice call to the right transcript. The
persona comes from that session's transcript, so a learner-created client is the same character
in Text and Voice.

The agent has no Supabase login. `middleware.ts` skips the user check for exactly
`/api/voice/persona`, `/api/voice/activity` and `/api/voice/action`, and each of those routes
requires the shared `VOICE_AGENT_SECRET` instead (`lib/voice/agentAuth.ts`). The agent never
creates a transcript and stops writing once the learner ends the session.

LiveKit Cloud is only the realtime relay (audio in/out) plus **LiveKit Inference**, a bundled
speech-to-text/text-to-speech API — it does not see your Anthropic key or run the LLM. The LLM
is still your existing Claude account, called from `voice-agent/agent.py` the same way
`lib/chat/llm.ts` calls it for the Text tab.

## 1. Create a LiveKit Cloud project (one-time, ~5 minutes)

1. Go to **https://cloud.livekit.io** and sign up (GitHub or Google sign-in works) — the free tier
   covers a classroom demo easily.
2. After signing in you land in a new project automatically. If not, click **Create project** and
   name it anything (e.g. `telehealth-practice-room`).
3. Open the project, then **Settings → API keys** in the left sidebar.
4. Click **Create key**. It shows you three values you need — copy all three somewhere safe:
   - **API Key** (starts with `API...`)
   - **API Secret** (only shown once — if you lose it, delete the key and make a new one)
   - **WebSocket URL** (starts with `wss://...`, shown at the top of the API keys page)
5. On the same **Settings** page, confirm **LiveKit Inference** is enabled for the project (it's
   on by default for new projects) — that's what provides speech-to-text/text-to-speech without
   you needing a separate Deepgram/Cartesia account.

That's the whole hosting setup — no servers to deploy. The two processes below (Next.js app, and
the Python voice agent) connect *out* to LiveKit Cloud; nothing needs to be publicly reachable.

## 2. Configure both processes with the same values

**Main app** — add to `.env.local` (same file as `ANTHROPIC_API_KEY`):

```
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=API...
LIVEKIT_API_SECRET=...
VOICE_AGENT_SECRET=<any random 16+ character string>
```

Generate the secret with `python -c "import secrets; print(secrets.token_urlsafe(32))"`.
Supabase settings (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) are needed
for login as usual (see `.env.example`).

**Voice agent** — copy `voice-agent/.env.example` to `voice-agent/.env` and fill in the *same*
three values and `VOICE_AGENT_SECRET`, plus your existing `ANTHROPIC_API_KEY`:

```
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=API...
LIVEKIT_API_SECRET=...
ANTHROPIC_API_KEY=sk-ant-...
ANTHROPIC_MODEL=claude-haiku-4-5
NEXTJS_BASE_URL=http://localhost:3000
VOICE_AGENT_SECRET=<same value as in .env.local>
```

Both `.env.local` and `voice-agent/.env` are git-ignored — never commit real keys/secrets.

## 3. Install and run

Two terminals, both left running while you test voice:

```bash
# Terminal 1 — the Next.js app (same as always)
npm install
npm run dev
```

```bash
# Terminal 2 — the voice agent (separate Python environment)
cd voice-agent
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python agent.py dev
```

`agent.py dev` connects to your LiveKit Cloud project and waits for a room to join — you'll see
log lines confirming the connection. Leave it running.

With both running: open `http://localhost:3000`, log in, start a practice session on
`/sessions/new`, and allow microphone access when the default **Voice** tab connects.
Use **Retry voice** if a browser permission or connection error interrupts startup. If you
haven't typed anything yet, the client speaks the opening line, and both sides of the conversation appear as captions in the
panel and get written to the transcript, identically to a Text-mode conversation.

## What's new in the repo

| File | Purpose |
|---|---|
| `app/api/livekit-token/route.ts` | Mints a short-lived LiveKit join token for a session ID (server-only; the browser never sees `LIVEKIT_API_SECRET`) |
| `app/api/voice/persona/route.ts` | Returns the session's persona (`personaForTranscript`) to the agent only, so the Python agent doesn't duplicate the system prompt |
| `lib/voice/agentAuth.ts`, `lib/voice/agentRoutes.ts` | The shared-secret check for agent-only routes and the paths middleware lets through to it |
| `components/chat/VoicePanel.tsx` | Browser UI: connects to the LiveKit room, renders captions from the transcription data channel, mic start/mute/stop |
| `voice-agent/agent.py` | The LiveKit Agents entrypoint: STT → Claude → TTS, writing every finalized turn to the transcript |
| `voice-agent/transcript_client.py` | Reads the transcript and appends spoken turns through `/api/voice/transcript` (in order, from one background writer) |
| `app/api/voice/transcript/route.ts` | Agent-only transcript read/append; never creates a session, 409 after the session ended |
| `lib/chat/transcriptDb.ts`, `supabase/migrations/…_practice_transcripts.sql` | Supabase storage mode: one row per session, atomic appends in the database |
| `voice-agent/Dockerfile`, `.dockerignore` | Container for hosting the agent on LiveKit Cloud |
| `voice-agent/persona_client.py` | Fetches the session's persona from `/api/voice/persona` instead of hardcoding it a second time |
| `voice-agent/next_api.py` | Base URL and `VOICE_AGENT_SECRET` header for the agent's calls to Next.js |
| `app/api/voice/activity/route.ts` | Validates and describes an activity snapshot with the shared activity registry for the voice agent; with `record: true` it also logs the learner's update to the transcript |
| `app/api/voice/action/route.ts` | Validates an activity tool call the LLM made during a call (`select_mood`, `replace_whiteboard_with_svg`) with the shared registry and records it in the transcript with its `actions` |
| `voice-agent/activity_client.py` | Calls `/api/voice/activity` (context + tool list) and `/api/voice/action` from the agent |

## How continuity between Text and Voice works

The transcript is created when the learner starts the session on `/sessions/new`; the agent never
creates one. If the learner hasn't spoken yet, the client says the scripted opening line out loud.
Starting Voice mode on a session that already has messages — because the learner typed first, or
had an earlier voice call — loads the existing transcript, primes the LLM's chat history from it,
and stays silent (no repeated greeting); the learner can just start talking.
Every finalized turn, from either side, is appended live, so switching back to Text immediately
shows what was said by voice.

## Voice and the on-screen activities

The voice agent uses the same activity interface as the text chat: each activity registers
its state with `useActivityTools(activityId, state, onAction)` (`components/session/ActivityBridge.tsx`)
and describes itself in its definition under `lib/activities/`. Nothing activity-specific lives
in the voice code, so an activity connected to the bridge is visible to Jacob in voice mode too.

```
Activity component --useActivityTools--> ActivityBridge
VoicePanel --capture() every 500 ms, send on change--> LiveKit room, topic "telehealth.activity"
voice-agent/agent.py --POST /api/voice/activity--> activity registry (validate + describe)
                     <-- prompt context ---------
                     -> Jacob's instructions are updated; on a feelings-chart change he reacts out loud
                     <-- tool list (name, description, inputSchema) -> offered to the LLM as tools
Jacob calls a tool --POST /api/voice/action--> registry validates + records the action
voice-agent/agent.py --LiveKit topic "telehealth.action"--> VoicePanel --capture().dispatch()--> activity
```

- Opening an activity only updates Jacob's context. Changing the state of an activity in
  `REACTIVE_ACTIVITIES` (currently just `feelings`) also records an `activity` entry in the transcript
  and has Jacob respond in character.
- Jacob can use the tools of the activities in `VOICE_TOOL_ACTIVITIES` (`feelings`, `whiteboard`).
  The tools come from the registry, so a new activity only needs to be added to that set. The change
  his own tool call causes on screen is not treated as a learner change (`pending_self_change`), so he
  does not react to himself or log it as an `activity` entry.
- When the feelings chart or a blank whiteboard opens during a call (opened by the learner or by the
  client), the client uses it once on their own: picks their feeling, or draws a simple feelings face
  (`AUTO_ACTIONS`, a forced tool call). It never draws over a board that already has marks.
  Feelings faces come from `voice-agent/feeling_faces.py` (one ready-made face per feelings-chart
  option, tool `draw_feeling_face`): the model only picks the feeling, because model-written SVG often
  curved the mouth the wrong way. The face still goes through `/api/voice/action` and the sanitizer.
  Turn off with `VOICE_AUTO_ACTIVITY_ACTIONS=false` in `voice-agent/.env`.
- The client can open an activity on the learner's screen with the `open_activity` tool (sent on
  topic `telehealth.navigate`; VoicePanel switches to `/practice/<sessionId>/<activity>`), at most once
  a minute, and chess only if the learner asks. Turn off with `VOICE_CLIENT_OPENS_ACTIVITIES=false`.
- The whiteboard is not reactive to learner marks; besides the opening face, the client draws only when the learner asks, and drawing replaces the board.
- Chess is deliberately not a voice tool: after each learner move the hidden ChatPanel still requests
  Jacob's move through `/api/chat` (shown in the Text tab), and the voice agent reads that stored reply
  out loud (`announce_chess_move`), so the move is never made twice.
- The browser snapshot is untrusted: `/api/voice/activity` validates it exactly like `/api/chat` does.

## Checking speech recognition errors

The learner's lines in the transcript (`data/transcripts/<sessionId>.json`, or **Options → download**
in the Text tab) are exactly what the speech-to-text model heard. Compare them with what was said:
if those lines are wrong, the error is in recognition; if they are right but Jacob's reply is off, it
is in the LLM/persona step. Recognition is set to English only (`language="en"`), which was more
accurate than the multilingual mode.

## Known limits (prototype)

- File storage (local default) is process-local; use `PRACTICE_STORAGE=supabase` for the hosted
  site, where appends are atomic in the database across server instances.
- Voice needs server transcript storage; the Voice tab is hidden in browser storage mode
  (`PRACTICE_STORAGE=browser`, the default on Vercel when nothing is set).
- The free LiveKit Cloud Build plan has small inference credits for STT/TTS, a 5-session limit
  and cold starts for hosted agents; check the project's usage page before a demo.
- The LiveKit room is protected by the token route (owner only), but a learner could still keep a
  call open briefly after ending the session; the agent records nothing after `endedAt` is set.
- Do not send real client or patient data through this voice pipeline — same guidance as the
  Text tab, now also covering a third-party speech-to-text/text-to-speech vendor via LiveKit
  Inference, in addition to the LLM provider.

## Hosting the voice online (Vercel + LiveKit Cloud)

1. **Database (once):** Supabase dashboard → SQL Editor → paste
   `supabase/migrations/20261130000000_practice_transcripts.sql` → Run.
2. **Vercel → Settings → Environment Variables (Production):** `PRACTICE_STORAGE=supabase`,
   `SUPABASE_SECRET_KEY` (Supabase → Project Settings → API Keys → a *secret* key),
   `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `VOICE_AGENT_SECRET` (a new random
   value), `LIVEKIT_AGENT_NAME=telehealth-voice`, and the existing `ANTHROPIC_API_KEY`. Redeploy.
   Older app versions treat `PRACTICE_STORAGE=supabase` as browser mode, so these can be added safely
   before the new code is deployed.
3. **Agent on LiveKit Cloud** (from `voice-agent/`, with the LiveKit CLI installed):
   `lk cloud auth`, then
   `lk agent create --secrets-file secrets.env` where `secrets.env` (never committed) holds
   `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `NEXTJS_BASE_URL=https://<production Vercel URL>`,
   `VOICE_AGENT_SECRET` (same as Vercel) and `LIVEKIT_AGENT_NAME=telehealth-voice`. Do not put
   `LIVEKIT_URL`/`LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET` in it; LiveKit Cloud injects them.
   Later changes: `lk agent deploy`. Logs: `lk agent logs`.
4. **Local development on the same LiveKit project:** set `LIVEKIT_AGENT_NAME=telehealth-voice-dev`
   in both `.env.local` and `voice-agent/.env`, so local calls go to the local agent and site calls
   go to the hosted one.

## Changing the voice or STT/TTS models

`voice-agent/agent.py` hardcodes sensible defaults:

```python
stt=inference.STT("deepgram/nova-3", language="en"),
tts=inference.TTS("cartesia/sonic-3", voice="9626c31c-bec5-4cca-baa8-f8ba9e84c8bc"),
```

Browse available models/voices at https://docs.livekit.io/agents/models/stt/ and
https://docs.livekit.io/agents/models/tts/ and swap the strings — no other code changes needed.
