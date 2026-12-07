import type { ActivityAction } from "../activities/types";
import { MOOD_OPTIONS } from "../mood/moodTypes";
import type { TranscriptEntry } from "./types";

/**
 * How a transcript entry is described to people: who spoke, whether it was
 * typed or spoken, and what tools or activities it used. Pure functions with
 * no server imports, so the session pages, the text download, and the grader
 * prompt all describe entries the same way.
 */

const ACTIVITY_NAMES: Record<string, string> = {
  chess: "Chess",
  feelings: "Feelings chart",
  whiteboard: "Whiteboard",
};

/** Friendly name for an activity id; unknown ids fall back to "Activity". */
export function activityName(activityId: string | null | undefined): string {
  if (!activityId) return "Activity";
  return ACTIVITY_NAMES[activityId] ?? activityId;
}

/** "Voice" or "Chat" for a spoken or typed turn; null for events and old entries. */
export function channelLabel(entry: TranscriptEntry): "Voice" | "Chat" | null {
  if (entry.speaker !== "learner" && entry.speaker !== "virtual_client")
    return null;
  if (entry.channel === "voice") return "Voice";
  if (entry.channel === "chat") return "Chat";
  return null;
}

/** " (voice)" or " (chat)" for text lines, or an empty string when unknown. */
export function channelSuffix(entry: TranscriptEntry): string {
  const label = channelLabel(entry);
  return label ? ` (${label.toLowerCase()})` : "";
}

export function speakerLabel(
  entry: TranscriptEntry,
  clientName: string,
): string {
  switch (entry.speaker) {
    case "learner":
      return "You";
    case "virtual_client":
      return clientName;
    case "activity":
      return "Activity";
    default:
      return "Session event";
  }
}

function describeAction(action: ActivityAction): string {
  const input =
    typeof action.input === "object" && action.input !== null
      ? (action.input as Record<string, unknown>)
      : {};
  if (action.activityId === "chess" && typeof input.move === "string")
    return `Played chess move ${input.move}`;
  if (action.activityId === "feelings" && typeof input.moodId === "string") {
    const label =
      MOOD_OPTIONS.find((mood) => mood.id === input.moodId)?.label ??
      input.moodId;
    return `Chose the feeling "${label}" on the feelings chart`;
  }
  if (action.tool === "replace_whiteboard_with_svg")
    return "Drew on the whiteboard";
  return `Used ${activityName(action.activityId)} tool "${action.tool}"`;
}

/** Plain-English lines for each tool the entry used, in order. */
export function toolSummaries(entry: TranscriptEntry): string[] {
  const lines = (entry.actions ?? []).map(describeAction);
  if (entry.openingRequest)
    lines.push(`Asked to open ${activityName(entry.openingRequest.activityId)}`);
  return lines;
}

/** Short labels shown next to an entry: channel, tool use, scripted lines. */
export function entryBadges(entry: TranscriptEntry): string[] {
  const badges: string[] = [];
  const channel = channelLabel(entry);
  if (channel) badges.push(channel);
  if (toolSummaries(entry).length > 0) badges.push("Tool used");
  if (entry.model?.startsWith("scripted:")) badges.push("Scripted");
  return badges;
}
