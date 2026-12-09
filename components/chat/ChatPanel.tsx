"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useClientOpening } from "@/components/session/ClientOpening";
import {
  isRecord,
  isTranscript,
  MAX_MESSAGE_LENGTH,
} from "@/lib/chat/validation";
import type {
  ChatRequestBody,
  Transcript,
  TranscriptEntry,
} from "@/lib/chat/types";
import { isOpeningCommand } from "@/lib/activities/opening";
import {
  loadBrowserSession,
  saveBrowserSession,
} from "@/lib/chat/browserSession";
import { activityName, channelLabel } from "@/lib/chat/entryDisplay";
import {
  readPauseMs,
  replyDelayMs,
  waitForMinimumThinkTime,
} from "@/lib/chat/thinkDelay";
import { usePracticeSession } from "@/components/session/PracticeSession";
import {
  useActivityBridge,
  type ActivityTurnDispatchRequest,
  type ActivityTurnReply,
} from "@/components/session/ActivityBridge";

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ChatPanel({
  compact = false,
  sessionId,
  userId,
  browserSession = false,
  active = true,
}: {
  compact?: boolean;
  sessionId: string;
  userId: string;
  browserSession?: boolean;
  active?: boolean;
}) {
  const activityBridge = useActivityBridge();
  const clientOpening = useClientOpening();
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const clientName = usePracticeSession().client.name;
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  // True during the short "reading" pause before the typing indicator appears.
  const [holdTyping, setHoldTyping] = useState(false);
  const holdTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sessionIdRef = useRef(sessionId);
  const loadingRef = useRef(loading);
  sessionIdRef.current = sessionId;
  loadingRef.current = loading;

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const transcriptRequest = useRef<AbortController | null>(null);
  const activeSession = useRef<string | null>(null);
  const sendInFlight = useRef(false);
  const transcriptRef = useRef<Transcript | null>(null);
  const previouslyActive = useRef(active);
  const openingEventsInFlight = useRef(false);
  const startedOpeningFollowUps = useRef(new Set<string>());
  const finishedOpeningFollowUps = useRef(new Set<string>());

  const acceptTranscript = useCallback(
    (transcript: Transcript) => {
      if (browserSession) saveBrowserSession(transcript);
      transcriptRef.current = transcript;
      setEntries(transcript.entries);
    },
    [browserSession],
  );

  const loadTranscript = useCallback(
    async (id: string, quiet = false): Promise<Transcript | null> => {
      const previousTranscript = transcriptRef.current;
      transcriptRequest.current?.abort();
      const controller = new AbortController();
      transcriptRequest.current = controller;
      activeSession.current = id;

      if (!quiet) {
        setLoading(true);
        setError(null);
      }

      try {
        if (browserSession) {
          const saved = loadBrowserSession(id, userId);
          if (!saved || saved.endedAt)
            throw new Error(
              "This session is unavailable in this tab. Start a new practice session.",
            );
          acceptTranscript(saved);
          return saved;
        }
        const res = await fetch(`/api/transcripts/${encodeURIComponent(id)}`, {
          cache: "no-store",
          signal: controller.signal,
        });

        const data: unknown = await res.json();

        if (!res.ok)
          throw new Error(
            isRecord(data) && typeof data.error === "string"
              ? data.error
              : "Could not load the session.",
          );

        if (!isTranscript(data) || data.sessionId !== id)
          throw new Error("The session returned an invalid transcript.");

        if (controller.signal.aborted) return null;
        // A voice writer may finish after a mode switch. Reconcile quietly,
        // without replacing a newer typed turn or interrupting an active send.
        if (quiet && (sendInFlight.current || openingEventsInFlight.current || transcriptRef.current !== previousTranscript)) return null;
        acceptTranscript(data);
        return data;
      } catch (err) {
        if (!controller.signal.aborted && !quiet)
          setError(
            err instanceof Error ? err.message : "Could not load the session.",
          );
        return null;
      } finally {
        if (!controller.signal.aborted && !quiet) setLoading(false);
      }
    },
    [browserSession, userId, acceptTranscript],
  );

  const flushOpeningEvents = useCallback(async () => {
    if (
      openingEventsInFlight.current ||
      sendInFlight.current ||
      loadingRef.current
    )
      return;
    const pendingFollowUp = clientOpening
      .successfulOpenings()
      .some(
        ({ command }) =>
          command.followUp &&
          !finishedOpeningFollowUps.current.has(command.followUp.requestId),
      );
    const { events } = clientOpening.capture();
    if (pendingFollowUp || events.length === 0) return;

    const id = sessionIdRef.current;
    if (!id || activeSession.current !== id) return;
    openingEventsInFlight.current = true;
    let recorded = false;
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: id,
          ...(browserSession
            ? { transcript: transcriptRef.current ?? undefined }
            : {}),
          events,
        } satisfies ChatRequestBody),
      });
      const data: unknown = await response.json().catch(() => null);
      if (activeSession.current !== id) return;
      if (
        isRecord(data) &&
        Array.isArray(data.acknowledgedEventIds)
      )
        clientOpening.acknowledge(
          data.acknowledgedEventIds.filter(
            (value): value is string => typeof value === "string",
          ),
        );
      if (
        !response.ok ||
        !isRecord(data) ||
        !isTranscript(data.transcript) ||
        data.transcript.sessionId !== id
      )
        throw new Error(
          isRecord(data) && typeof data.error === "string"
            ? data.error
            : "Could not record the client-control result.",
        );
      acceptTranscript(data.transcript);
      recorded = true;
    } catch (error) {
      if (activeSession.current === id)
        setError(
          error instanceof Error
            ? error.message
            : "Could not record the client-control result.",
        );
    } finally {
      openingEventsInFlight.current = false;
      if (
        recorded &&
        clientOpening.capture().events.length > 0 &&
        !sendInFlight.current
      )
        queueMicrotask(() => void flushOpeningEvents());
    }
  }, [acceptTranscript, browserSession, clientOpening]);

  useEffect(() => {
    const unsubscribe = clientOpening.subscribe(() => {
      void flushOpeningEvents();
    });
    return unsubscribe;
  }, [clientOpening, flushOpeningEvents]);

  useEffect(() => {
    if (!loading) void flushOpeningEvents();
  }, [flushOpeningEvents, loading]);

  useEffect(() => {
    void loadTranscript(sessionId);

    return () => {
      activeSession.current = null;
      transcriptRequest.current?.abort();
    };
  }, [loadTranscript, sessionId]);

  useEffect(() => {
    if (active && !previouslyActive.current) void loadTranscript(sessionId);
    previouslyActive.current = active;
  }, [active, loadTranscript, sessionId]);

  useEffect(() => {
    if (!active || browserSession) return;
    const timer = window.setInterval(() => {
      if (!loadingRef.current && !sendInFlight.current && !openingEventsInFlight.current) void loadTranscript(sessionId, true);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [active, browserSession, loadTranscript, sessionId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [entries, sending]);

  async function send() {
    const text = draft.trim();
    if (!text || !sessionId || loading || sendInFlight.current) return;

    const activityCapture = activityBridge.capture();
    const activity = activityCapture.snapshot;
    const openingCapture = clientOpening.capture();
    sendInFlight.current = true;
    const lastSeq = entries.at(-1)?.seq ?? 0;

    setSending(true);
    setError(null);
    setDraft("");

    // The client reads the message first; "typing" appears after a short pause.
    const startedAt = performance.now();
    setHoldTyping(true);
    holdTypingTimer.current = setTimeout(
      () => setHoldTyping(false),
      readPauseMs(),
    );

    // Show the learner's message right away; the server response replaces it.
    const optimistic: TranscriptEntry = {
      seq: -1,
      speaker: "learner",
      text,
      timestamp: new Date().toISOString(),
    };
    setEntries((prev) => [...prev, optimistic]);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId,
          ...(browserSession
            ? { transcript: transcriptRef.current ?? undefined }
            : {}),
          message: text,
          opening: openingCapture.opening,
          events: openingCapture.events,
          ...(activity ? { activity } : {}),
        } satisfies ChatRequestBody),
      });

      const data: unknown = await res.json().catch(() => null);

      if (activeSession.current !== sessionId) return;

      if (isRecord(data) && Array.isArray(data.acknowledgedEventIds))
        clientOpening.acknowledge(
          data.acknowledgedEventIds.filter(
            (value): value is string => typeof value === "string",
          ),
        );

      if (!res.ok) {
        if (browserSession && isRecord(data) && isTranscript(data.transcript))
          acceptTranscript(data.transcript);
        // The server keeps the learner message in the transcript even on failure.
        await loadTranscript(sessionId);
        if (activeSession.current === sessionId)
          setError(
            isRecord(data) && typeof data.error === "string"
              ? data.error
              : "The virtual client could not respond. Try again.",
          );
        return;
      }

      if (
        !isRecord(data) ||
        !isTranscript(data.transcript) ||
        data.transcript.sessionId !== sessionId
      )
        throw new Error("Invalid chat response");

       // Pace the reply like a person typing it: longer answers take longer.
      const replyText = data.transcript.entries
        .filter(
          (entry) => entry.seq > lastSeq && entry.speaker === "virtual_client",
        )
        .at(-1)?.text;
      if (replyText) {
        await waitForMinimumThinkTime(startedAt, replyDelayMs(replyText));
        if (activeSession.current !== sessionId) return;
      }

      acceptTranscript(data.transcript);
      if (isOpeningCommand(data.opening)) clientOpening.open(data.opening);
      const rejectedActivityAction = data.transcript.entries.some(
        (entry) =>
          entry.seq > lastSeq &&
          entry.speaker === "system" &&
          entry.text.startsWith("Rejected activity tool call"),
      );
      if (rejectedActivityAction)
        setError(
          "The client couldn't complete the activity action. Ask them to try again.",
        );

      const actions = data.transcript.entries
        .filter(
          (entry) => entry.seq > lastSeq && entry.speaker === "virtual_client",
        )
        .flatMap((entry) => entry.actions ?? []);
      activityCapture.dispatch(actions);
    } catch {
      if (activeSession.current !== sessionId) return;

      // A lost response does not mean the server failed to record the message.
      const transcript = await loadTranscript(sessionId);

      if (activeSession.current !== sessionId) return;

      const recorded = transcript?.entries.some(
        (entry) =>
          entry.seq > lastSeq &&
          entry.speaker === "learner" &&
          entry.text === text,
      );

      if (transcript && !recorded) setDraft((current) => current || text);

      setError(
        browserSession
          ? "Could not get a reply. Please try again."
          : recorded
          ? "Your message was recorded, but the reply could not be confirmed."
          : "Could not confirm whether your message was sent. Check the transcript before trying again.",
      );
    } finally {
      sendInFlight.current = false;
      if (holdTypingTimer.current) clearTimeout(holdTypingTimer.current);
      setHoldTyping(false);

      if (activeSession.current === sessionId) {
        setSending(false);
        inputRef.current?.focus();
      }
      void flushOpeningEvents();
    }
  }

  const requestActivityTurn = useCallback(
    async (
      request: ActivityTurnDispatchRequest,
    ): Promise<ActivityTurnReply | void> => {
      if (sendInFlight.current)
        throw new Error("The chat is busy; retry the activity turn in a moment.");

      sendInFlight.current = true;
      setSending(true);
      let id: string | null = null;
      let reconciledTranscript: Transcript | null = null;
      const startedAt = performance.now();
      setError(null);

      try {
        for (let attempt = 0; attempt < 120; attempt += 1) {
          id = sessionIdRef.current;
          if (id && !loadingRef.current) break;
          await new Promise((resolve) => window.setTimeout(resolve, 25));
        }
        id = sessionIdRef.current;
        if (!id || loadingRef.current)
          throw new Error(
            "The session chat did not finish loading. Retry the chess move.",
          );

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            sessionId: id,
            ...(browserSession
              ? { transcript: transcriptRef.current ?? undefined }
              : {}),
            activityTurn: {
              activity: request.snapshot,
              requestId: request.requestId,
              event: request.event,
            },
            events: clientOpening.capture().events,
          } satisfies ChatRequestBody),
        });
        const data: unknown = await res.json().catch(() => null);
        if (activeSession.current !== id) return;
        if (isRecord(data) && Array.isArray(data.acknowledgedEventIds))
          clientOpening.acknowledge(
            data.acknowledgedEventIds.filter(
              (value): value is string => typeof value === "string",
            ),
          );

        if (
          res.ok &&
          isRecord(data) &&
          isTranscript(data.transcript) &&
          data.transcript.sessionId === id &&
          isRecord(data.reply) &&
          data.reply.speaker === "virtual_client" &&
          data.reply.activityTurnId === request.requestId
        ) {
          acceptTranscript(data.transcript);
          const replySequence = (data.reply as Record<string, unknown>).seq;
          const savedReply = data.transcript.entries.find(
            (entry) =>
              entry.speaker === "virtual_client" &&
              entry.seq === replySequence &&
              entry.activityTurnId === request.requestId,
          );
          if (!savedReply?.actions?.length)
            throw new Error(
              "The session returned an invalid activity turn reply.",
            );
          await waitForMinimumThinkTime(startedAt);
          request.dispatch(savedReply.actions ?? []);
          return { text: savedReply.text, actions: savedReply.actions };
        }

        if (browserSession && isRecord(data) && isTranscript(data.transcript))
          acceptTranscript(data.transcript);
        reconciledTranscript = await loadTranscript(id);
        const savedReply = reconciledTranscript?.entries.find(
          (entry) =>
            entry.speaker === "virtual_client" &&
            entry.activityTurnId === request.requestId &&
            (entry.actions?.length ?? 0) > 0,
        );
        if (savedReply) {
          await waitForMinimumThinkTime(startedAt);
          request.dispatch(savedReply.actions ?? []);
          return { text: savedReply.text, actions: savedReply.actions ?? [] };
        }

        const errorMessage =
          isRecord(data) && typeof data.error === "string"
            ? data.error
            : "The virtual client could not complete this activity turn.";
        setError(errorMessage);
        throw new Error(errorMessage);
      } catch (requestError) {
        if (id && activeSession.current === id) {
          if (!reconciledTranscript)
            reconciledTranscript = await loadTranscript(id);
          const savedReply = reconciledTranscript?.entries.find(
            (entry) =>
              entry.speaker === "virtual_client" &&
              entry.activityTurnId === request.requestId &&
              (entry.actions?.length ?? 0) > 0,
          );
          if (savedReply) {
            await waitForMinimumThinkTime(startedAt);
            request.dispatch(savedReply.actions ?? []);
            return { text: savedReply.text, actions: savedReply.actions ?? [] };
          }
        }
        throw requestError;
      } finally {
        sendInFlight.current = false;
        setSending(false);
        void flushOpeningEvents();
      }
    },
    [
      loadTranscript,
      browserSession,
      acceptTranscript,
      clientOpening,
      flushOpeningEvents,
    ],
  );

  useEffect(
    () => activityBridge.registerTurnRequester(requestActivityTurn),
    [activityBridge, requestActivityTurn],
  );

  useEffect(() => {
    let cancelled = false;
    const startReadyFollowUps = () => {
      for (const { command } of clientOpening.successfulOpenings()) {
        const followUp = command.followUp;
        if (!followUp || startedOpeningFollowUps.current.has(followUp.requestId))
          continue;
        startedOpeningFollowUps.current.add(followUp.requestId);
        void (async () => {
          for (let attempt = 0; sendInFlight.current && attempt < 120; attempt++)
            await new Promise((resolve) => window.setTimeout(resolve, 25));
          if (cancelled) return;
          if (sendInFlight.current)
            throw new Error("The chat is still busy; try the activity again.");
          await activityBridge.requestTurn({
            requestId: followUp.requestId,
            event: {
              type: "client_opening_followup",
              openingRequestId: followUp.openingRequestId,
            },
          });
        })().catch((requestError: unknown) => {
          if (!cancelled)
            setError(
              requestError instanceof Error
                ? requestError.message
                : "The client could not use the activity after opening it.",
            );
        }).finally(() => {
          finishedOpeningFollowUps.current.add(followUp.requestId);
          void flushOpeningEvents();
        });
      }
    };
    const unsubscribe = clientOpening.subscribe(startReadyFollowUps);
    startReadyFollowUps();
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [activityBridge, clientOpening, flushOpeningEvents]);

  const visible = entries.filter(
    (entry) =>
      (entry.speaker !== "system" ||
        entry.platformEvent?.type === "opening_result") &&
      (entry.speaker === "learner" || entry.text.trim().length > 0),
  );

  return (
    <div className="session-chat-panel flex h-full flex-col bg-cream">
      <div
        className={`flex shrink-0 items-center justify-between gap-2 border-b border-charcoal/10 bg-white py-3 ${compact ? "px-4" : "flex-wrap px-6"}`}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-charcoal">
            Session with {clientName}
          </p>
          <p
            className="truncate text-xs text-charcoal/50"
            title={sessionId ?? undefined}
          >
            {browserSession
              ? "This conversation is kept only in this browser tab"
              : "Review saved conversations in Account → Session logs"}
          </p>
        </div>
      </div>

      <div
        ref={scrollRef}
        className={`min-h-0 flex-1 overflow-y-auto py-5 ${compact ? "px-4" : "px-6"}`}
        aria-live="polite"
      >
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {loading && visible.length === 0 && (
            <p className="text-center text-sm text-charcoal/50">
              Connecting to the session…
            </p>
          )}

          {!loading && visible.length === 0 && (
            <p className="text-center text-sm text-charcoal/50">
              {clientName} is in the session. Say hello to begin.
            </p>
          )}

          {visible.map((e, i) => {
            const mine = e.speaker === "learner";
            const activityEvent = e.speaker === "activity";
            const openingOutcome = e.platformEvent?.type === "opening_result";

            return (
              <div
                key={`${e.seq}-${i}`}
                className={`flex flex-col ${activityEvent || openingOutcome ? "items-center" : mine ? "items-end" : "items-start"}`}
              >
                <div
                  className={`whitespace-pre-wrap rounded-2xl px-4 py-2 text-sm leading-relaxed ${
                    activityEvent || openingOutcome
                      ? "max-w-full rounded-panel border border-sage/30 bg-sage/10 text-center text-charcoal"
                      : mine
                        ? "rounded-br-sm bg-sage text-white"
                        : "rounded-bl-sm border border-charcoal/10 bg-white text-charcoal"
                  } ${compact ? "max-w-[92%]" : "max-w-[80%]"}`}
                >
                  {(activityEvent || openingOutcome) && (
                    <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-charcoal/50">
                      {openingOutcome
                        ? "Navigation result"
                        : e.activityEvent?.type === "client_opening_followup"
                          ? "Client activity"
                          : `${activityName(e.activityEvent?.activityId ?? e.activity?.activityId)} activity`}
                    </span>
                  )}
                  {e.text}
                </div>

                <span className="mt-1 px-1 text-[11px] text-charcoal/45">
                  {openingOutcome
                    ? "Session"
                    : activityEvent
                      ? "Activity"
                      : mine
                        ? "You"
                        : clientName}
                   {channelLabel(e) ? ` · ${channelLabel(e)}` : ""} ·{" "}
                   {formatTime(e.timestamp)}
                </span>
              </div>
            );
          })}

          {sending && !holdTyping && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-bl-sm border border-charcoal/10 bg-white px-4 py-2 text-sm italic text-charcoal/50">
                {clientName} is typing…
              </div>
            </div>
          )}
        </div>
      </div>

      <div
        className={`shrink-0 border-t border-charcoal/10 bg-white py-3 ${compact ? "px-4" : "px-6"}`}
      >
        <div className="mx-auto max-w-2xl">
          {error && (
            <p
              role="alert"
              className="mb-2 rounded-panel bg-terracotta/10 px-3 py-2 text-sm text-terracotta"
            >
              {error}
            </p>
          )}

          <form
            className="flex items-end gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              void send();
            }}
          >
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(ev) => setDraft(ev.target.value)}
              onKeyDown={(ev) => {
                if (
                  ev.key === "Enter" &&
                  !ev.shiftKey &&
                  !ev.nativeEvent.isComposing
                ) {
                  ev.preventDefault();
                  void send();
                }
              }}
              rows={2}
              maxLength={MAX_MESSAGE_LENGTH}
              placeholder={`Message ${clientName}…`}
              aria-label={`Message ${clientName}`}
              disabled={!sessionId || loading}
              className="min-h-[44px] flex-1 resize-none rounded-panel border border-charcoal/20 px-3 py-2 text-sm text-charcoal outline-none focus:border-sage focus:ring-1 focus:ring-sage disabled:bg-cream"
            />

            <button
              type="submit"
              disabled={!draft.trim() || loading || sending || !sessionId}
              className="h-[44px] rounded-panel bg-charcoal px-4 text-sm font-medium text-white disabled:opacity-40"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
