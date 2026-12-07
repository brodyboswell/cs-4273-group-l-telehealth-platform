/**
 * Shared types for the learner <-> virtual-client chat and its transcript.
 *
 * Vocabulary (matches AGENTS.md):
 * - "learner"        = the social-work student typing in the chat (the human).
 * - "virtual_client" = the simulated patient ("Alex") whose replies come from the LLM.
 * - "system"         = events the platform records itself (session start, errors).
 */
import type {
  ActivityAvailabilityNotice,
  ActivityAction,
  ActivitySnapshot,
  ActivityTurnEvent,
} from "@/lib/activities/types";
import type { VirtualClient } from "./clientProfile";
import type { OpeningCommand, PlatformEvent } from "@/lib/activities/opening";

export type Speaker = "learner" | "virtual_client" | "system" | "activity";

/** How a learner or virtual_client turn was delivered. Absent on older entries and events. */
export type Channel = "chat" | "voice";

export interface TranscriptEntry {
  /** 1-based position in the session; guarantees a stable order for replay and grading. */
  seq: number;
  speaker: Speaker;
  text: string;
  /** ISO-8601 timestamp (UTC) of when the server recorded the entry. */
  timestamp: string;
  /** For learner and virtual_client turns: typed in the chat or spoken in a voice call. */
  channel?: Channel;
  /** For virtual_client entries: how long the model took to answer, in ms. */
  latencyMs?: number;
  /** For virtual_client entries: which provider/model produced the reply. */
  model?: string;
  /** Validated activity state accompanying a learner message. */
  activity?: ActivitySnapshot | null;
  /** Validated activity actions returned by the virtual client. */
  actions?: ActivityAction[];
  /** Metadata for a platform-generated, client-visible activity notice. */
  activityNotice?: ActivityAvailabilityNotice;
  /** Structured, nonverbal learner or platform activity event. */
  activityEvent?: ActivityTurnEvent;
  /** Idempotency key for the virtual-client reply to an activity turn. */
  activityTurnId?: string;
  /** The virtual client's validated request to open an activity. */
  openingRequest?: OpeningCommand;
  /** A browser-confirmed client control or opening outcome. */
  platformEvent?: PlatformEvent;
}

export interface Transcript {
  /** Supabase user ID. Absent only on legacy prototype transcripts. */
  ownerId?: string;
  sessionId: string;
  name?: string;
  endedAt?: string;
  personaId: string;
  personaName: string;
  /** Learner-created client; absent on sessions that use the default persona. */
  client?: VirtualClient;
  createdAt: string;
  updatedAt: string;
  entries: TranscriptEntry[];
}

/** One turn of conversation history as sent to the LLM provider. */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Body of POST /api/chat */
export interface ChatMessageRequestBody {
  sessionId: string;
  transcript?: Transcript;
  message: string;
  activity?: ActivitySnapshot;
  opening?: {
    enabled: boolean;
    eligible: boolean;
    currentActivityId: string | null;
  };
  events?: PlatformEvent[];
}

export interface ActivityTurnRequestBody {
  sessionId: string;
  transcript?: Transcript;
  activityTurn: {
    activity: ActivitySnapshot;
    requestId: string;
    event: unknown;
  };
  events?: PlatformEvent[];
}

export interface PlatformEventsRequestBody {
  sessionId: string;
  transcript?: Transcript;
  events: PlatformEvent[];
}

export type ChatRequestBody =
  | ChatMessageRequestBody
  | ActivityTurnRequestBody
  | PlatformEventsRequestBody;

/** Successful response of POST /api/chat */
export interface ChatResponseBody {
  reply: TranscriptEntry;
  learnerEntry: TranscriptEntry;
  transcript: Transcript;
  opening?: OpeningCommand;
  acknowledgedEventIds?: string[];
}

export interface ActivityTurnResponseBody {
  activityEvent: TranscriptEntry;
  reply: TranscriptEntry;
  transcript: Transcript;
  acknowledgedEventIds?: string[];
}

export interface PlatformEventsResponseBody {
  transcript: Transcript;
  acknowledgedEventIds: string[];
}
