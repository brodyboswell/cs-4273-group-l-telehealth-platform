/**
 * The voice agent's access to a practice session's transcript, so it never
 * touches transcript files or the database directly and can run anywhere
 * (on a laptop or hosted on LiveKit Cloud). Agent only: requires the shared
 * VOICE_AGENT_SECRET header (lib/voice/agentAuth.ts).
 *
 * GET  ?sessionId=…  -> { transcript }
 * POST { sessionId, speaker: "learner" | "virtual_client", text, model?, latencyMs? }
 *      -> { entry }   (appends one spoken turn; 409 once the session has ended)
 *
 * Works the same in file and Supabase storage; never creates a session.
 */
import { jsonError } from "@/lib/chat/http";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import {
  appendEntry,
  readTranscript,
  withSessionLock,
} from "@/lib/chat/transcriptStore";
import type { TranscriptEntry } from "@/lib/chat/types";
import {
  isRecord,
  isValidSessionId,
  MAX_MESSAGE_LENGTH,
} from "@/lib/chat/validation";
import { isVoiceAgentRequest } from "@/lib/voice/agentAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { headers: { "cache-control": "no-store" } };
const MAX_MODEL_LENGTH = 120;
const MAX_LATENCY_MS = 10 * 60 * 1000;

function guard(request: Request): Response | null {
  if (!isVoiceAgentRequest(request))
    return jsonError(401, "Voice agent credentials are missing or invalid.");
  if (usesBrowserSessions())
    return jsonError(503, "Voice sessions need server transcript storage.");
  return null;
}

const invalidSessionId = () =>
  jsonError(400, "sessionId must be 8–64 letters, numbers, dashes or underscores.");

export async function GET(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  const sessionId = new URL(request.url).searchParams.get("sessionId");
  if (!isValidSessionId(sessionId)) return invalidSessionId();
  const transcript = await readTranscript(sessionId);
  if (!transcript) return jsonError(404, "Practice session not found.");
  return Response.json({ transcript }, NO_STORE);
}

export async function POST(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Request body must be JSON.");
  }
  if (!isRecord(body)) return jsonError(400, "Request body must be an object.");

  const { sessionId, speaker, text, model, latencyMs } = body;
  if (!isValidSessionId(sessionId)) return invalidSessionId();
  if (speaker !== "learner" && speaker !== "virtual_client")
    return jsonError(400, 'speaker must be "learner" or "virtual_client".');
  if (typeof text !== "string" || !text.trim())
    return jsonError(400, "text cannot be empty.");
  if (text.length > MAX_MESSAGE_LENGTH)
    return jsonError(413, `text is too long (max ${MAX_MESSAGE_LENGTH} characters).`);
  if (
    model !== undefined &&
    (typeof model !== "string" || !model.trim() || model.length > MAX_MODEL_LENGTH)
  )
    return jsonError(400, "model must be a short string.");
  if (
    latencyMs !== undefined &&
    (typeof latencyMs !== "number" ||
      !Number.isFinite(latencyMs) ||
      latencyMs < 0 ||
      latencyMs > MAX_LATENCY_MS)
  )
    return jsonError(400, "latencyMs must be a non-negative number of milliseconds.");

  let result: TranscriptEntry | "missing" | "ended";
  try {
    result = await withSessionLock(sessionId, async () => {
      const transcript = await readTranscript(sessionId);
      if (!transcript) return "missing";
      if (transcript.endedAt) return "ended";
      return appendEntry(transcript, speaker, text.trim(), {
        channel: "voice",
        ...(typeof model === "string" ? { model } : {}),
        ...(typeof latencyMs === "number" ? { latencyMs: Math.round(latencyMs) } : {}),
      });
    });
  } catch {
    return jsonError(500, "Could not save the spoken turn.");
  }
  if (result === "missing") return jsonError(404, "Practice session not found.");
  if (result === "ended") return jsonError(409, "This practice session has ended.");
  return Response.json({ entry: result }, NO_STORE);
}
