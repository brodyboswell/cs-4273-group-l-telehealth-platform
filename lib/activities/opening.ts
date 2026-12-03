export interface OpeningContext {
  enabled: boolean;
  eligible: boolean;
  currentActivityId: string | null;
}

export interface OpeningFollowUpRequest {
  requestId: string;
  activityId: string;
  openingRequestId: string;
}

export interface OpeningCommand {
  requestId: string;
  activityId: string;
  status: "requested" | "noop";
  followUp?: OpeningFollowUpRequest;
}

export type OpeningResultReason =
  | "destination_visible"
  | "control_disabled"
  | "screen_ineligible"
  | "invalid_target"
  | "navigation_pending"
  | "navigation_failed"
  | "destination_changed";

export type PlatformEvent =
  | {
      id: string;
      occurredAt: string;
      type: "client_control";
      enabled: boolean;
    }
  | {
      id: string;
      occurredAt: string;
      type: "opening_result";
      requestId: string;
      activityId: string;
      outcome: "opened" | "refused";
      reason: OpeningResultReason;
      conversationMode?: "text" | "voice";
    };

const OPENING_RESULT_REASONS = new Set<OpeningResultReason>([
  "destination_visible",
  "control_disabled",
  "screen_ineligible",
  "invalid_target",
  "navigation_pending",
  "navigation_failed",
  "destination_changed",
]);

export function parseOpeningContext(value: unknown): OpeningContext {
  if (value === undefined)
    return { enabled: false, eligible: false, currentActivityId: null };
  if (
    !isRecord(value) ||
    typeof value.enabled !== "boolean" ||
    typeof value.eligible !== "boolean" ||
    (value.currentActivityId !== null &&
      (typeof value.currentActivityId !== "string" ||
        value.currentActivityId.length > 80)) ||
    Object.keys(value).some(
      (key) => !["enabled", "eligible", "currentActivityId"].includes(key),
    )
  )
    throw new Error("Invalid client-opening context.");

  return {
    enabled: value.enabled,
    eligible: value.eligible,
    currentActivityId: value.currentActivityId as string | null,
  };
}

export function isOpeningCommand(value: unknown): value is OpeningCommand {
  if (
    !isRecord(value) ||
    !isSafeId(value.requestId, 120) ||
    !isSafeId(value.activityId, 80) ||
    (value.status !== "requested" && value.status !== "noop")
  )
    return false;

  if (value.followUp === undefined) return true;
  return (
    value.status === "requested" &&
    isRecord(value.followUp) &&
    Object.keys(value.followUp).length === 3 &&
    value.followUp.requestId === `opening-followup-${value.requestId}` &&
    value.followUp.activityId === value.activityId &&
    value.followUp.openingRequestId === value.requestId
  );
}

export function isPlatformEvent(value: unknown): value is PlatformEvent {
  if (
    !isRecord(value) ||
    !isSafeId(value.id, 120) ||
    typeof value.occurredAt !== "string" ||
    !Number.isFinite(Date.parse(value.occurredAt))
  )
    return false;

  if (value.type === "client_control")
    return (
      typeof value.enabled === "boolean" &&
      Object.keys(value).every((key) =>
        ["id", "occurredAt", "type", "enabled"].includes(key),
      )
    );

  return (
    value.type === "opening_result" &&
    isSafeId(value.requestId, 120) &&
    isSafeId(value.activityId, 80) &&
    (value.outcome === "opened" || value.outcome === "refused") &&
    typeof value.reason === "string" &&
    OPENING_RESULT_REASONS.has(value.reason as OpeningResultReason) &&
    (value.conversationMode === undefined ||
      value.conversationMode === "text" ||
      value.conversationMode === "voice") &&
    Object.keys(value).every((key) =>
      [
        "id",
        "occurredAt",
        "type",
        "requestId",
        "activityId",
        "outcome",
        "reason",
        "conversationMode",
      ].includes(key),
    )
  );
}

export function parsePlatformEvents(value: unknown): PlatformEvent[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 200 || !value.every(isPlatformEvent))
    throw new Error("Invalid client-opening events.");
  return value;
}

function isSafeId(value: unknown, maxLength: number): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLength &&
    /^[\w-]+$/.test(value)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
