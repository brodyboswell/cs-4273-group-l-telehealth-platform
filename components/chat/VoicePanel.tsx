"use client";

/**
 * Realtime voice session with the virtual client, over LiveKit.
 *
 * Audio only (no video): the browser publishes the learner's microphone and
 * plays back the agent's spoken reply. Live captions come from the text
 * streams LiveKit Agents forwards on the "lk.transcription" topic — one
 * stream per spoken segment, updated as interim text arrives and finalized
 * once the turn is done. See voice-agent/agent.py for the server side,
 * which also appends every finished turn to the same saved transcript
 * app/api/chat and ChatPanel use, so switching between text and voice mode
 * keeps one continuous session log.
 *
 * It also shares the on-screen activity with the agent: while a call is live,
 * the current ActivityBridge snapshot is sent on the "telehealth.activity"
 * topic whenever it changes (and again when the agent joins), so Jacob knows
 * what the learner is looking at and can react to feelings-chart selections.
 *
 * In the other direction, when Jacob uses an activity tool by voice (picking a
 * feeling, drawing on the whiteboard) the agent has the server validate and
 * record the action, then sends it here on the "telehealth.action" topic. It is
 * applied with ActivityBridge.capture().dispatch(), the same path the text
 * chat uses, so the activity component cannot tell the difference.
 *
 * The client can also open an activity by voice (the agent's open_activity
 * tool): the agent sends {"open": activityId} on "telehealth.navigate" and the
 * page switches to that activity. The call keeps running because this panel
 * lives in the session layout, which stays mounted across activity pages.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type TextStreamReader,
} from "livekit-client";
import { useActivityBridge } from "@/components/session/ActivityBridge";
import type { ActivityAction } from "@/lib/activities/types";
import { isRecord, isTranscript } from "@/lib/chat/validation";

const TOPIC_TRANSCRIPTION = "lk.transcription";
const ATTR_SEGMENT_ID = "lk.segment_id";
const ATTR_FINAL = "lk.transcription_final";
// Must match ACTIVITY_TOPIC in voice-agent/agent.py.
const ACTIVITY_TOPIC = "telehealth.activity";
// Must match ACTION_TOPIC in voice-agent/agent.py.
const ACTION_TOPIC = "telehealth.action";
// Must match NAVIGATE_TOPIC in voice-agent/agent.py.
const NAVIGATE_TOPIC = "telehealth.navigate";
// Activity pages the client may open, under /practice/<sessionId>/.
const OPENABLE_ACTIVITIES = new Set(["feelings", "whiteboard", "chess"]);
// How often to check the ActivityBridge for changes during a call. The bridge
// is read on demand (capture()), so polling avoids changing that shared
// interface that every activity component uses.
const ACTIVITY_POLL_MS = 500;

type CallStatus = "idle" | "connecting" | "connected" | "error";

interface CaptionLine {
  segmentId: string;
  speaker: "learner" | "virtual_client";
  text: string;
  final: boolean;
}

export function VoicePanel({
  sessionId,
  personaName = "the virtual client",
  active = true,
}: {
  /** The practice session from the URL; also the LiveKit room name. */
  sessionId: string;
  personaName?: string;
  active?: boolean;
}) {
  const [status, setStatus] = useState<CallStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [captions, setCaptions] = useState<CaptionLine[]>([]);
  const [muted, setMuted] = useState(false);
  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);
  const localIdentityRef = useRef<string | null>(null);
  const captionsRef = useRef<HTMLDivElement>(null);
  const activityBridge = useActivityBridge();
  const router = useRouter();
  const lastSentActivityRef = useRef<string | null>(null);
  const attemptRef = useRef(0);
  const startingRef = useRef(false);
  const startRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    captionsRef.current?.scrollTo({
      top: captionsRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [captions]);

  const shareActivity = useCallback(
    async (force = false) => {
      const room = roomRef.current;
      if (!room || room.state !== ConnectionState.Connected) return;
      const message = JSON.stringify({
        activity: activityBridge.capture().snapshot,
      });
      if (!force && message === lastSentActivityRef.current) return;
      lastSentActivityRef.current = message;
      try {
        await room.localParticipant.sendText(message, {
          topic: ACTIVITY_TOPIC,
        });
      } catch {
        // Retry on the next poll rather than interrupting the call.
        lastSentActivityRef.current = null;
      }
    },
    [activityBridge],
  );

  useEffect(() => {
    if (status !== "connected") return;
    void shareActivity(true);
    const timer = window.setInterval(() => {
      void shareActivity();
    }, ACTIVITY_POLL_MS);
    return () => window.clearInterval(timer);
  }, [shareActivity, status]);

  const cleanup = useCallback(() => {
    attemptRef.current += 1;
    startingRef.current = false;
    const room = roomRef.current;
    roomRef.current = null;
    if (room) {
      room.unregisterTextStreamHandler(TOPIC_TRANSCRIPTION);
      room.unregisterTextStreamHandler(ACTION_TOPIC);
      room.unregisterTextStreamHandler(NAVIGATE_TOPIC);
      room.disconnect();
    }
    if (audioContainerRef.current) audioContainerRef.current.innerHTML = "";
  }, []);

  // Defer until after mount so Strict Mode's trial effect does not open a call.
  // Switching to Text releases the microphone; activity navigation keeps it alive.
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => { void startRef.current(); }, 0);
    return () => { window.clearTimeout(timer); cleanup(); setStatus("idle"); };
  }, [active, cleanup, sessionId]);

  async function start() {
    if (startingRef.current || roomRef.current) return;
    startingRef.current = true;
    const attempt = ++attemptRef.current;
    setStatus("connecting");
    setErrorMessage(null);

    try {
      // The same saved conversation appears in both modes, including earlier text turns.
      const historyResponse = await fetch(`/api/transcripts/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
      const history: unknown = await historyResponse.json();
      if (attempt !== attemptRef.current) return;
      if (!historyResponse.ok || !isTranscript(history) || history.sessionId !== sessionId)
        throw new Error("Could not load the conversation. Please retry before starting voice.");
      setCaptions(history.entries.flatMap(entry =>
        (entry.speaker === "learner" || entry.speaker === "virtual_client") && entry.text.trim()
          ? [{ segmentId: `saved-${entry.seq}`, speaker: entry.speaker, text: entry.text, final: true }]
          : []));
      const res = await fetch("/api/livekit-token", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId }),
      });
      const data = await res.json().catch(() => null);
      if (attempt !== attemptRef.current) return;
      if (!res.ok) {
        throw new Error(
          data?.error ?? "Could not start the voice session.",
        );
      }

      if (!isRecord(data) || typeof data.identity !== "string" || typeof data.url !== "string" || typeof data.token !== "string")
        throw new Error("The voice connection returned an invalid response. Please retry.");
      localIdentityRef.current = data.identity;
      const room = new Room();
      roomRef.current = room;

      room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack) => {
        if (roomRef.current === room && track.kind === Track.Kind.Audio) {
          const el = track.attach();
          el.autoplay = true;
          audioContainerRef.current?.appendChild(el);
        }
      });
      room.on(RoomEvent.ParticipantConnected, () => {
        void shareActivity(true);
      });
      room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
        for (const el of track.detach()) el.remove();
      });
      room.on(RoomEvent.Disconnected, () => {
        if (roomRef.current !== room) return;
        roomRef.current = null;
        setStatus((current) => (current === "error" ? current : "idle"));
        setMuted(false);
      });

      room.registerTextStreamHandler(
        TOPIC_TRANSCRIPTION,
        async (reader: TextStreamReader, participantInfo: { identity: string }) => {
          const senderIdentity = participantInfo.identity;
          const text = await reader.readAll();
          if (attempt !== attemptRef.current) return;
          const attrs = reader.info.attributes ?? {};
          const segmentId = attrs[ATTR_SEGMENT_ID] ?? reader.info.id;
          const final = attrs[ATTR_FINAL] === "true";
          const speaker: CaptionLine["speaker"] =
            senderIdentity && senderIdentity === localIdentityRef.current
              ? "learner"
              : "virtual_client";

          setCaptions((prev) => {
            const idx = prev.findIndex((c) => c.segmentId === segmentId);
            const line: CaptionLine = { segmentId, speaker, text, final };
            if (idx === -1) return [...prev, line];
            const next = [...prev];
            next[idx] = line;
            return next;
          });
        },
      );

      room.registerTextStreamHandler(
        ACTION_TOPIC,
        async (reader: TextStreamReader, participantInfo: { identity: string }) => {
          // Only the agent sends actions; ignore anything from this browser.
          if (participantInfo.identity === localIdentityRef.current) return;
          const action = parseActionMessage(await reader.readAll());
          if (attempt === attemptRef.current && action) activityBridge.capture().dispatch([action]);
        },
      );

      room.registerTextStreamHandler(
        NAVIGATE_TOPIC,
        async (reader: TextStreamReader, participantInfo: { identity: string }) => {
          if (participantInfo.identity === localIdentityRef.current) return;
          const activityId = parseOpenMessage(await reader.readAll());
          if (attempt === attemptRef.current && activityId)
            router.push(`/practice/${encodeURIComponent(sessionId)}/${activityId}`);
        },
      );

      await room.connect(data.url as string, data.token as string);
      if (attempt !== attemptRef.current) { void room.disconnect(); return; }
      await room.localParticipant.setMicrophoneEnabled(true);
      if (attempt !== attemptRef.current) { void room.disconnect(); return; }
      setMuted(false);
      setStatus("connected");
    } catch (err) {
      if (attempt !== attemptRef.current) return;
      setStatus("error");
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Could not start the voice session.",
      );
      cleanup();
    } finally {
      if (attempt === attemptRef.current) startingRef.current = false;
    }
  }
  startRef.current = start;

  function stop() {
    cleanup();
    setStatus("idle");
    setMuted(false);
  }

  async function toggleMute() {
    const room = roomRef.current;
    if (!room) return;
    const next = !muted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!next);
      setMuted(next);
      setErrorMessage(null);
    } catch {
      setErrorMessage("Could not change the microphone. Check your browser microphone permission and try again.");
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-cream">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-charcoal/10 bg-white px-6 py-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-charcoal">
            Voice session with {personaName}
          </p>
          <p className="truncate text-xs text-charcoal/50">
            {status === "connected"
              ? muted ? "Microphone muted — unmute to speak." : "Live — speak naturally, replies are also recorded as text."
              : status === "connecting"
                ? "Connecting…"
                : status === "error"
                  ? "Could not connect."
                  : "Voice paused."}
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          {status === "connected" && (
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={muted}
              className="rounded-panel border border-charcoal/20 px-3 py-1.5 text-charcoal hover:bg-cream"
            >
              {muted ? "Unmute" : "Mute"}
            </button>
          )}
          {status === "connected" || status === "connecting" ? (
            <button
              type="button"
              onClick={stop}
              className="rounded-panel bg-charcoal px-3 py-1.5 text-white hover:opacity-90"
            >
              {status === "connecting" ? "Cancel" : "Pause voice"}
            </button>
          ) : (
            <button
              type="button"
              onClick={start}
              className="rounded-panel bg-charcoal px-3 py-1.5 text-white hover:opacity-90"
            >
              {status === "error" ? "Retry voice" : "Resume voice"}
            </button>
          )}
        </div>
      </div>

      <div
        ref={captionsRef}
        className="min-h-0 flex-1 overflow-y-auto px-6 py-5"
        aria-live="polite"
      >
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {errorMessage && (
            <p
              role="alert"
              className="rounded-panel bg-terracotta/10 px-3 py-2 text-sm text-terracotta"
            >
              {errorMessage}
            </p>
          )}
          {status === "idle" && !errorMessage && (
            <p className="text-center text-sm text-charcoal/50">
              Select &ldquo;Resume voice&rdquo; and allow microphone access
              to talk with {personaName}, or switch to Text to type.
            </p>
          )}
          {captions.map((line) => (
            <div
              key={line.segmentId}
              className={`flex flex-col ${line.speaker === "learner" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                  line.speaker === "learner"
                    ? "rounded-br-sm bg-sage text-white"
                    : "rounded-bl-sm border border-charcoal/10 bg-white text-charcoal"
                } ${line.final ? "" : "opacity-60"}`}
              >
                {line.text || "…"}
              </div>
              <span className="mt-1 px-1 text-[11px] text-charcoal/45">
                {line.speaker === "learner" ? "You" : personaName}
                {!line.final && " · listening…"}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Audio elements for subscribed remote tracks; captions are shown above instead. */}
      <div ref={audioContainerRef} className="hidden" aria-hidden />
    </div>
  );
}

/** Parses {"action": ActivityAction} from the agent; the server already validated it. */
function parseActionMessage(raw: string): ActivityAction | null {
  try {
    const message: unknown = JSON.parse(raw);
    if (!isRecord(message) || !isRecord(message.action)) return null;
    const { activityId, tool, input } = message.action;
    if (
      typeof activityId !== "string" ||
      typeof tool !== "string" ||
      !isRecord(input)
    )
      return null;
    return { activityId, tool, input };
  } catch {
    return null;
  }
}

/** Parses {"open": activityId} from the agent; only known activity pages are opened. */
function parseOpenMessage(raw: string): string | null {
  try {
    const message: unknown = JSON.parse(raw);
    if (!isRecord(message) || typeof message.open !== "string") return null;
    return OPENABLE_ACTIVITIES.has(message.open) ? message.open : null;
  } catch {
    return null;
  }
}
