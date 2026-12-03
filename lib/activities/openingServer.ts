import { randomUUID } from "node:crypto";
import type { LlmToolDefinition } from "@/lib/chat/llm";
import { isRecord } from "@/lib/chat/validation";
import { appendEntry } from "@/lib/chat/transcriptStore";
import type { Transcript } from "@/lib/chat/types";
import { activityRegistry } from "./catalog";
import type { OpeningCommand, OpeningContext, PlatformEvent } from "./opening";

export function openingTools(context: OpeningContext): LlmToolDefinition[] {
  if (!context.enabled || !context.eligible) return [];

  const activities = activityRegistry.listActivities();
  return [
    {
      name: "open_activity",
      description:
        "Ask to open one activity on the shared screen. This must be the only tool call in the response. Treat this as a request; the browser will confirm whether navigation succeeded.",
      inputSchema: {
        type: "object",
        properties: {
          activityId: {
            type: "string",
            enum: activities.map(({ activityId }) => activityId),
          },
        },
        required: ["activityId"],
        additionalProperties: false,
      },
    },
  ];
}

export function openingGuidance(context: OpeningContext): string {
  if (context.enabled && context.eligible)
    return [
      "You may ask to open the feelings chart or whiteboard when it would help the conversation.",
      "Open chess only when the learner asks to play chess.",
      "Call open_activity by itself. Say it as a request, and never claim the destination is open before the browser confirms it.",
      "If the requested activity is already on screen, do not call open_activity; use its ordinary activity tool only when the learner invites you.",
    ].join(" ");

  return "You cannot open an activity from this screen or while Client control is off. If an activity would help, ask the learner to open it. Never claim you opened or changed the screen. Ordinary tools for the activity already on screen remain available when appropriate.";
}

export function openingRequestText(command: OpeningCommand): string {
  const activity = activityRegistry
    .listActivities()
    .find(({ activityId }) => activityId === command.activityId);
  const label = activity?.label ?? "activity";
  return command.status === "noop"
    ? `We’re already on the ${label}. Would you like to use it?`
    : `Could we open the ${label} together?`;
}

export function rejectedOpeningText(): string {
  return "Could you open that activity for us? I can’t change the screen right now.";
}

export async function requestActivityOpening(
  transcript: Transcript,
  context: OpeningContext,
  input: unknown,
  requestId = randomUUID(),
): Promise<OpeningCommand> {
  if (!context.enabled || !context.eligible)
    throw new Error("Client opening is unavailable on this screen.");
  if (
    !isRecord(input) ||
    Object.keys(input).some((key) => key !== "activityId") ||
    typeof input.activityId !== "string"
  )
    throw new Error("Choose one supported activity to open.");

  const activity = activityRegistry
    .listActivities()
    .find(({ activityId }) => activityId === input.activityId);
  if (!activity) throw new Error("Choose one supported activity to open.");
  if (
    context.currentActivityId !== null &&
    !activityRegistry
      .listActivities()
      .some(({ activityId }) => activityId === context.currentActivityId)
  )
    throw new Error("The current activity is invalid.");

  const existing = transcript.entries.find(
    (entry) => entry.openingRequest?.requestId === requestId,
  )?.openingRequest;
  if (existing) return existing;

  const isCurrentActivity = input.activityId === context.currentActivityId;
  const followUp =
    !isCurrentActivity && activityRegistry.getOpeningFollowUp(input.activityId)
      ? {
          requestId: `opening-followup-${requestId}`,
          activityId: input.activityId,
          openingRequestId: requestId,
        }
      : undefined;
  const command: OpeningCommand = {
    requestId,
    activityId: input.activityId,
    status: isCurrentActivity ? "noop" : "requested",
    ...(followUp ? { followUp } : {}),
  };

  await appendEntry(
    transcript,
    "system",
    `The virtual client requested ${isCurrentActivity ? "to stay on" : "opening"} the ${activity.label}.`,
    { openingRequest: command },
  );
  return command;
}

export async function recordPlatformEvents(
  transcript: Transcript,
  events: PlatformEvent[],
): Promise<string[]> {
  validateOpeningResults(transcript, events);

  for (const event of events) {
    const existing = transcript.entries.find(
      (entry) => entry.platformEvent?.id === event.id,
    );
    if (existing) {
      if (JSON.stringify(existing.platformEvent) !== JSON.stringify(event))
        throw new Error("A client-opening event ID was reused.");
      continue;
    }

    const text =
      event.type === "client_control"
        ? `Client control ${event.enabled ? "enabled" : "disabled"}.`
        : event.outcome === "opened"
          ? `The ${activityLabel(event.activityId)} is open now.`
          : `I couldn't open the ${activityLabel(event.activityId)}. You can open it from Activities.`;
    await appendEntry(transcript, "system", text, { platformEvent: event });
  }

  return events.map(({ id }) => id);
}

function validateOpeningResults(transcript: Transcript, events: PlatformEvent[]) {
  const seenRequests = new Set<string>();
  for (const event of events) {
    if (event.type !== "opening_result") continue;
    const alreadyRecorded = transcript.entries.some(
      (entry) => entry.platformEvent?.id === event.id,
    );
    if (alreadyRecorded) continue;
    if (seenRequests.has(event.requestId))
      throw new Error("An opening can have only one browser outcome.");
    seenRequests.add(event.requestId);

    const request = transcript.entries.find(
      (entry) => entry.openingRequest?.requestId === event.requestId,
    )?.openingRequest;
    if (
      !request ||
      request.status !== "requested" ||
      request.activityId !== event.activityId ||
      (event.outcome === "opened" && event.reason !== "destination_visible") ||
      (event.outcome === "refused" && event.reason === "destination_visible")
    )
      throw new Error("Opening outcome has no matching client request.");

    const priorOutcome = transcript.entries.some(
      (entry) =>
        entry.platformEvent?.type === "opening_result" &&
        entry.platformEvent.requestId === event.requestId,
    );
    if (priorOutcome)
      throw new Error("An opening already has a browser outcome.");
  }
}

function activityLabel(activityId: string): string {
  return (
    activityRegistry
      .listActivities()
      .find(({ activityId: registeredId }) => registeredId === activityId)
      ?.label ?? "activity"
  );
}
