import { auth } from "@/lib/auth/server";
/**
 * POST /api/chat accepts a learner message or an activity-triggered client turn.
 * Conversation history always comes from the ordered server transcript.
 */
import {
  generateClientReply,
  LlmError,
  type LlmToolDefinition,
} from "@/lib/chat/llm";
import { activityRegistry } from "@/lib/activities/catalog";
import {
  openingRequestText,
  openingTools,
  openingGuidance,
  recordPlatformEvents,
  rejectedOpeningText,
  requestActivityOpening,
} from "@/lib/activities/openingServer";
import {
  parseOpeningContext,
  parsePlatformEvents,
  type OpeningCommand,
  type OpeningContext,
  type PlatformEvent,
} from "@/lib/activities/opening";
import {
  ActivityRegistryError,
  buildAvailabilityMessage,
  buildActivityContext,
  type ResolvedActivity,
} from "@/lib/activities/registry";
import type { ActivityAction, ActivityTurnEvent } from "@/lib/activities/types";
import { personaForTranscript } from "@/lib/chat/clientPersona";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import {
  appendEntry,
  getOwnedTranscript,
  SessionEndedError,
  TranscriptAccessError,
  toChatHistory,
  withSessionLock,
} from "@/lib/chat/transcriptStore";
import { jsonError } from "@/lib/chat/http";
import {
  isRecord,
  isTranscript,
  isValidSessionId,
  MAX_MESSAGE_LENGTH,
} from "@/lib/chat/validation";
import type {
  ActivityTurnResponseBody,
  ChatResponseBody,
  PlatformEventsResponseBody,
  Transcript,
  TranscriptEntry,
} from "@/lib/chat/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type ChatOperation =
  | {
      kind: "message";
      text: string;
      activity: unknown;
      opening: OpeningContext;
      events: PlatformEvent[];
    }
  | {
      kind: "activity_turn";
      activity: unknown;
      requestId: string;
      event: unknown;
      events: PlatformEvent[];
    }
  | { kind: "platform_events"; events: PlatformEvent[] };

export async function POST(request: Request) {
  const user = await auth.getUser();
  if (!user) return jsonError(401, "Please log in to continue.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Request body must be JSON.");
  }

  if (!isRecord(body))
    return jsonError(400, "Request body must be a JSON object.");
  const { sessionId } = body;
  if (!isValidSessionId(sessionId)) {
    return jsonError(
      400,
      "sessionId must be 8–64 letters, numbers, dashes or underscores.",
    );
  }

  let openingContext: OpeningContext;
  let platformEvents: PlatformEvent[];
  try {
    openingContext = parseOpeningContext(body.opening);
    platformEvents = parsePlatformEvents(body.events);
  } catch (error) {
    return jsonError(
      400,
      error instanceof Error ? error.message : "Invalid client-opening data.",
    );
  }

  let operation: ChatOperation;
  const browserSession = usesBrowserSessions();
  if (
    browserSession &&
    (!isTranscript(body.transcript) ||
      body.transcript.sessionId !== sessionId ||
      body.transcript.ownerId !== user.id ||
      body.transcript.personaId !== personaForTranscript(body.transcript).id)
  )
    return jsonError(
      400,
      "The practice conversation is unavailable. Start a new session.",
    );
  if (body.activityTurn !== undefined) {
    if (body.message !== undefined || !isRecord(body.activityTurn))
      return jsonError(
        400,
        "activityTurn requests cannot include a chat message.",
      );
    const turn = body.activityTurn;
    if (
      typeof turn.requestId !== "string" ||
      !("activity" in turn) ||
      !("event" in turn)
    )
      return jsonError(
        400,
        "activityTurn must include its activity, requestId and event.",
      );
    operation = {
      kind: "activity_turn",
      activity: turn.activity,
      requestId: turn.requestId,
      event: turn.event,
      events: platformEvents,
    };
  } else {
    const { message } = body;
    if (message === undefined && platformEvents.length > 0) {
      operation = { kind: "platform_events", events: platformEvents };
    } else if (typeof message !== "string" || !message.trim())
      return jsonError(400, "message cannot be empty.");
    else {
      const text = message.trim();
      if (text.length > MAX_MESSAGE_LENGTH)
        return jsonError(
          413,
          `message is too long (max ${MAX_MESSAGE_LENGTH} characters).`,
        );
      operation = {
        kind: "message",
        text,
        activity: body.activity,
        opening: openingContext,
        events: platformEvents,
      };
    }
  }

  let activeActivity: ResolvedActivity | null = null;
  let activityEvent: ActivityTurnEvent | null = null;
  let requiredTurnToolName: string | undefined;
  try {
    if (operation.kind !== "platform_events" && operation.activity !== undefined)
      activeActivity = activityRegistry.resolve(operation.activity);
    if (operation.kind === "activity_turn") {
      if (!activeActivity)
        throw new ActivityRegistryError(
          "A client turn requires an active activity.",
        );
      activityEvent = activityRegistry.validateTurnEvent(
        activeActivity.activityId,
        operation.requestId,
        operation.event,
        activeActivity.state,
      );
      requiredTurnToolName =
        activityEvent.type === "client_opening_followup"
          ? activeActivity.openingFollowUp?.toolName
          : activeActivity.requiredToolName;
      if (!requiredTurnToolName)
        throw new ActivityRegistryError(
          "No activity tool is available for this client turn.",
        );
    }
  } catch (err) {
    return jsonError(
      400,
      err instanceof ActivityRegistryError
        ? err.message
        : "Activity context is invalid.",
    );
  }

  try {
    const result = await withSessionLock(sessionId, async () => {
      // Browser history is temporary prototype context, not an authoritative audit log.
      const transcript = browserSession
        ? (body.transcript as Transcript)
        : await getOwnedTranscript(sessionId, user.id);
      if (transcript.endedAt)
        throw new SessionEndedError(
          "This session has ended. Start a new practice session to continue.",
        );

      let acknowledgedEventIds: string[];
      try {
        acknowledgedEventIds = await recordPlatformEvents(
          transcript,
          operation.events,
        );
      } catch (error) {
        return {
          ok: false as const,
          status: 400,
          msg:
            error instanceof Error
              ? error.message
              : "Client-opening events are invalid.",
          transcript,
          acknowledgedEventIds: [],
        };
      }

      if (operation.kind === "platform_events")
        return {
          ok: true as const,
          body: {
            transcript,
            acknowledgedEventIds,
          } satisfies PlatformEventsResponseBody,
        };

      if (operation.kind === "activity_turn") {
        if (activityEvent?.type === "client_opening_followup") {
          const openingRequestId = isRecord(activityEvent.input)
            ? activityEvent.input.openingRequestId
            : undefined;
          const openingRequest = transcript.entries.find(
            (entry) => entry.openingRequest?.requestId === openingRequestId,
          )?.openingRequest;
          const successfulOpening = transcript.entries.some(
            (entry) =>
              entry.platformEvent?.type === "opening_result" &&
              entry.platformEvent.requestId === openingRequestId &&
              entry.platformEvent.activityId === activityEvent.activityId &&
              entry.platformEvent.outcome === "opened",
          );
          if (
            !openingRequest ||
            openingRequest.status !== "requested" ||
            openingRequest.activityId !== activityEvent.activityId ||
            openingRequest.followUp?.requestId !== operation.requestId ||
            !successfulOpening
          ) {
            const msg =
              "A confirmed client opening is required for this activity follow-up.";
            await appendEntry(
              transcript,
              "system",
              "Rejected client-opening activity follow-up.",
            );
            return {
              ok: false as const,
              status: 400,
              msg,
              transcript,
              acknowledgedEventIds,
            };
          }
        }
        const cachedReply = transcript.entries.find(
          (entry) =>
            entry.speaker === "virtual_client" &&
            entry.activityTurnId === operation.requestId &&
            (entry.actions?.length ?? 0) > 0,
        );
        if (cachedReply) {
          const savedEvent = transcript.entries.find(
            (entry) => entry.activityEvent?.requestId === operation.requestId,
          );
          if (savedEvent)
            return {
              ok: true as const,
              body: {
                activityEvent: savedEvent,
                reply: cachedReply,
                transcript,
                acknowledgedEventIds,
              } satisfies ActivityTurnResponseBody,
            };
        }
      }

      if (activeActivity) {
        await ensureAvailabilityNotice(transcript, activeActivity);
      }

      let learnerEntry: TranscriptEntry | undefined;
      let activityEntry: TranscriptEntry | undefined;
      if (operation.kind === "message") {
        learnerEntry = await appendEntry(
          transcript,
          "learner",
          operation.text,
          {
            channel: "chat",
            activity: activeActivity
              ? {
                  activityId: activeActivity.activityId,
                  state: activeActivity.state,
                }
              : null,
          },
        );
      } else if (operation.kind === "activity_turn") {
        activityEntry = transcript.entries.find(
          (entry) => entry.activityEvent?.requestId === operation.requestId,
        );
        if (!activityEntry) {
          activityEntry = await appendEntry(
            transcript,
            "activity",
            activityEvent!.text,
            {
              activity: {
                activityId: activeActivity!.activityId,
                state: activeActivity!.state,
              },
              activityEvent: activityEvent!,
            },
          );
        }
      }

      const started = performance.now();
      try {
        const activityContext = activeActivity
          ? buildActivityContext(activeActivity)
          : null;
        const turnInstruction =
          operation.kind === "activity_turn"
            ? "This is your turn in the active activity. Make exactly one required tool call. The platform will create the client-facing line from the validated action."
            : null;
        const systemPrompt = [
          personaForTranscript(transcript).systemPrompt,
          activityContext,
          openingGuidance(
            operation.kind === "message"
              ? operation.opening
              : { enabled: false, eligible: false, currentActivityId: null },
          ),
          turnInstruction,
          operation.kind === "activity_turn" &&
          activityEvent?.type === "client_opening_followup"
            ? activeActivity?.openingFollowUp?.instructions
            : null,
        ]
          .filter(Boolean)
          .join("\n\n");
        const tools: LlmToolDefinition[] = (activeActivity?.tools ?? []).map(
          ({ name, description, inputSchema, mockInput }) => ({
            name,
            description,
            inputSchema,
            ...(mockInput !== undefined ? { mockInput } : {}),
          }),
        );
        if (operation.kind === "message")
          tools.push(...openingTools(operation.opening));
        const reply = await generateClientReply(
          systemPrompt,
          toChatHistory(transcript),
          process.env,
          tools,
          requiredTurnToolName,
        );

        const actions: ActivityAction[] = [];
        const openingCall =
          operation.kind === "message"
            ? reply.toolCalls.find((call) => call.name === "open_activity")
            : undefined;
        const openingContextForOperation =
          operation.kind === "message"
            ? operation.opening
            : { enabled: false, eligible: false, currentActivityId: null };
        let opening: OpeningCommand | undefined;
        if (openingCall) {
          try {
            opening = await requestActivityOpening(
              transcript,
              openingContextForOperation,
              openingCall.input,
            );
          } catch (error) {
            const reason =
              error instanceof Error ? error.message : "Invalid opening request.";
            await appendEntry(
              transcript,
              "system",
              `Rejected activity tool call "open_activity": ${reason.slice(0, 240)}`,
            );
          }
        }

        const rejectedCalls: string[] = [];
        for (const call of reply.toolCalls) {
          if (call === openingCall) continue;
          try {
            if (openingCall)
              throw new ActivityRegistryError(
                "An activity opening must be the only action in its reply.",
              );
            if (!activeActivity)
              throw new ActivityRegistryError(
                `No active activity is available for tool "${call.name}".`,
              );
            actions.push(
              activityRegistry.validateAction(
                activeActivity.activityId,
                call.name,
                call.input,
                activeActivity.state,
              ),
            );
          } catch (err) {
            const reason =
              err instanceof Error ? err.message : "Invalid tool call.";
            rejectedCalls.push(call.name);
            await appendEntry(
              transcript,
              "system",
              `Rejected activity tool call "${call.name.slice(0, 80)}": ${reason.slice(0, 240)}`,
            );
          }
        }

        const requiredToolName = requiredTurnToolName;
        if (
          requiredToolName &&
          (reply.toolCalls.length !== 1 ||
            actions.length !== 1 ||
            actions[0]?.tool !== requiredToolName)
        ) {
          const fallbackText =
            actionSpeech(actions) ||
            actionClientText(actions) ||
            "I couldn't complete that activity action. Could you ask me to try again?";
          if (fallbackText) {
            await appendEntry(transcript, "virtual_client", fallbackText, {
              channel: "chat",
              model: reply.model,
              latencyMs: Math.round(performance.now() - started),
              ...(operation.kind === "activity_turn"
                ? { activityTurnId: operation.requestId }
                : {}),
            });
          }
          const msg =
            "The virtual client did not return one valid activity action.";
          await appendEntry(transcript, "system", msg);
          return {
            ok: false as const,
            status: 502,
            msg,
            transcript,
            acknowledgedEventIds,
          };
        }

        const rejectedActionFallback =
          rejectedCalls.length > 0
            ? "I couldn't complete one of those activity actions. Could you ask me to try again?"
            : "";
        const unconfirmedOpeningClaim =
          operation.kind === "message" &&
          !openingCall &&
          hasUnconfirmedOpeningClaim(reply.text);
        if (unconfirmedOpeningClaim)
          await appendEntry(
            transcript,
            "system",
            "Suppressed an unconfirmed client-opening claim.",
          );
        const replyText = openingCall
          ? opening
            ? openingRequestText(opening)
            : rejectedOpeningText()
          : unconfirmedOpeningClaim
            ? rejectedOpeningText()
          : actionSpeech(actions) ||
            (rejectedCalls.length > 0
              ? actionClientText(actions) || rejectedActionFallback
              : reply.text.trim() || actionClientText(actions));
        if (!replyText)
          throw new LlmError("The virtual client returned an empty reply.");

        const replyEntry = await appendEntry(
          transcript,
          "virtual_client",
          replyText,
          {
            channel: "chat",
            model: reply.model,
            latencyMs: Math.round(performance.now() - started),
            ...(actions.length > 0 ? { actions } : {}),
            ...(operation.kind === "activity_turn"
              ? { activityTurnId: operation.requestId }
              : {}),
          },
        );
        if (operation.kind === "activity_turn") {
          return {
            ok: true as const,
            body: {
              activityEvent: activityEntry!,
              reply: replyEntry,
              transcript,
              acknowledgedEventIds,
            } satisfies ActivityTurnResponseBody,
          };
        }
        return {
          ok: true as const,
          body: {
            reply: replyEntry,
            learnerEntry: learnerEntry!,
            transcript,
            ...(opening ? { opening } : {}),
            acknowledgedEventIds,
          } satisfies ChatResponseBody,
        };
      } catch (err) {
        const msg =
          err instanceof LlmError
            ? err.message
            : "Unexpected error while generating a reply.";
        await appendEntry(
          transcript,
          "system",
          `Virtual client failed to respond: ${msg}`,
        );
        if (!(err instanceof LlmError))
          console.error("[chat] unexpected error:", err);
        return {
          ok: false as const,
          status: err instanceof LlmError ? err.status : 500,
          msg,
          transcript,
          acknowledgedEventIds,
        };
      }
    });

    if (!result.ok)
      return Response.json(
        {
          error: result.msg,
          ...(browserSession && "transcript" in result
            ? { transcript: result.transcript }
            : {}),
          ...( "acknowledgedEventIds" in result
            ? { acknowledgedEventIds: result.acknowledgedEventIds }
            : {}),
        },
        { status: result.status, headers: { "cache-control": "no-store" } },
      );
    return Response.json(result.body, {
      headers: { "cache-control": "no-store" },
    });
  } catch (err) {
    if (err instanceof SessionEndedError) return jsonError(409, err.message);
    if (err instanceof TranscriptAccessError)
      return jsonError(404, "Transcript not found.");
    console.error("[chat] transcript storage error:", err);
    return jsonError(500, "Could not save the transcript.");
  }
}

async function ensureAvailabilityNotice(
  transcript: Transcript,
  activeActivity: ResolvedActivity,
) {
  const toolNames = activeActivity.tools.map(({ name }) => name).sort();
  if (toolNames.length === 0) return;

  const previousActivityEntry = [...transcript.entries]
    .reverse()
    .find(
      (entry) => entry.speaker === "learner" || entry.speaker === "activity",
    );
  const previousNotice = [...transcript.entries]
    .reverse()
    .find((entry) => entry.activityNotice)?.activityNotice;
  const sameActivity =
    previousActivityEntry?.activity?.activityId === activeActivity.activityId;
  const sameTools =
    previousNotice?.activityId === activeActivity.activityId &&
    previousNotice.toolNames.join("\0") === toolNames.join("\0");

  if (!sameActivity || !sameTools) {
    await appendEntry(
      transcript,
      "virtual_client",
      buildAvailabilityMessage(activeActivity),
      {
        activityNotice: {
          activityId: activeActivity.activityId,
          toolNames,
        },
      },
    );
  }
}

function actionClientText(actions: ActivityAction[]): string {
  for (const action of actions) {
    if (!isRecord(action.input)) continue;
    for (const field of ["commentary", "rationale"] as const) {
      const text = action.input[field];
      if (typeof text === "string" && text.trim()) return text.trim();
    }
  }
  return "";
}

function actionSpeech(actions: ActivityAction[]): string {
  for (const action of actions) {
    if (
      isRecord(action.input) &&
      typeof action.input.spokenText === "string" &&
      action.input.spokenText.trim()
    )
      return action.input.spokenText.trim();
  }
  return "";
}

function hasUnconfirmedOpeningClaim(text: string): boolean {
  return /\b(?:(?:i|we)(?:'ve| have)?|it(?:'s| is)|that(?:'s| is)|the (?:feelings chart|whiteboard|chess(?:board)?))\s+(?:just\s+|now\s+)?(?:opened|(?:is|are|was|were)\s+open|open|on screen|ready)\b/i.test(
    text,
  );
}
