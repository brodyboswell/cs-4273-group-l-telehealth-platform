/**
 * Supabase backend for transcriptStore.ts (PRACTICE_STORAGE=supabase).
 *
 * Uses the server-only SUPABASE_SECRET_KEY, because some writers have no
 * learner cookie (the hosted voice agent calls /api/voice/* with its own
 * secret). Ownership is still checked in the app, exactly as in file mode
 * (getOwnedTranscript); the table has row level security with no policies, so
 * browsers can never read it directly. Table and function:
 * supabase/migrations/20261130000000_practice_transcripts.sql.
 */
// Server-only module: never import this from a "use client" component.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Transcript, TranscriptEntry } from "./types";

const TABLE = "practice_transcripts";
const APPEND_FUNCTION = "append_practice_transcript_entry";
const LIST_LIMIT = 200;

/** The storage operations transcriptStore needs; replaceable in tests. */
export interface TranscriptDatabase {
  read(sessionId: string): Promise<unknown | null>;
  /** Inserts the transcript unless one with this sessionId already exists. */
  insertIfAbsent(transcript: Transcript): Promise<void>;
  /** Appends atomically (the database assigns seq) and returns the new transcript. */
  append(
    sessionId: string,
    entry: TranscriptEntry,
    endedAt?: string,
  ): Promise<unknown>;
  listOwned(ownerId: string): Promise<unknown[]>;
}

export class TranscriptDatabaseError extends Error {}

let override: TranscriptDatabase | null = null;
let cached: TranscriptDatabase | null = null;

/** Tests only: swap in an in-memory database (pass null to restore). */
export function setTranscriptDatabaseForTests(db: TranscriptDatabase | null) {
  override = db;
}

export function transcriptDatabase(): TranscriptDatabase {
  if (override) return override;
  if (!cached) cached = createSupabaseTranscriptDatabase();
  return cached;
}

function createSupabaseTranscriptDatabase(): TranscriptDatabase {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret)
    throw new TranscriptDatabaseError(
      "PRACTICE_STORAGE=supabase needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY.",
    );
  const client: SupabaseClient = createClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const fail = (action: string, error: { message: string }) =>
    new TranscriptDatabaseError(`Could not ${action} the transcript: ${error.message}`);

  return {
    async read(sessionId) {
      const { data, error } = await client
        .from(TABLE)
        .select("data")
        .eq("session_id", sessionId)
        .maybeSingle();
      if (error) throw fail("read", error);
      return data?.data ?? null;
    },

    async insertIfAbsent(transcript) {
      const { error } = await client.from(TABLE).upsert(
        {
          session_id: transcript.sessionId,
          owner_id: transcript.ownerId ?? null,
          data: transcript,
        },
        { onConflict: "session_id", ignoreDuplicates: true },
      );
      if (error) throw fail("create", error);
    },

    async append(sessionId, entry, endedAt) {
      const { data, error } = await client.rpc(APPEND_FUNCTION, {
        p_session_id: sessionId,
        p_entry: entry,
        p_ended_at: endedAt ?? null,
      });
      if (error) throw fail("save", error);
      return data;
    },

    async listOwned(ownerId) {
      const { data, error } = await client
        .from(TABLE)
        .select("data")
        .eq("owner_id", ownerId)
        .order("updated_at", { ascending: false })
        .limit(LIST_LIMIT);
      if (error) throw fail("list", error);
      return (data ?? []).map((row) => row.data);
    },
  };
}
