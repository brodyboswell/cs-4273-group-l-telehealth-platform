// Server-only storage for generated feedback; reports never replace transcript entries.
import { createHash, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { Transcript } from "@/lib/chat/types";
import { isRecord, isValidSessionId } from "@/lib/chat/validation";
import { usesBrowserSessions, usesDatabaseSessions } from "@/lib/chat/storageMode";
import { adminDatabase } from "@/lib/supabase/admin";
import type { GradeReport } from "./types";
import { isGradeReport } from "./validation";

export interface SavedFeedback {
  report: GradeReport;
  transcriptHash: string;
  transcriptEntryCount: number;
  transcriptUpdatedAt: string;
}

export interface FeedbackDatabase {
  read(sessionId: string, ownerId: string, hash?: string): Promise<unknown | null>;
  insert(sessionId: string, ownerId: string, feedback: SavedFeedback): Promise<void>;
}

let override: FeedbackDatabase | null = null;
export function setFeedbackDatabaseForTests(database: FeedbackDatabase | null) {
  override = database;
}

export function feedbackHash(transcript: Transcript): string {
  return createHash("sha256").update(JSON.stringify(transcript)).digest("hex");
}

function database(): FeedbackDatabase {
  if (override) return override;
  const client = adminDatabase();
  return {
    async read(sessionId, ownerId, hash) {
      let query = client.from("practice_feedback").select("data")
        .eq("session_id", sessionId).eq("owner_id", ownerId);
      if (hash) query = query.eq("transcript_hash", hash);
      const { data, error } = await query.order("transcript_entry_count", { ascending: false })
        .order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw new Error("Could not load saved feedback.");
      return data?.data ?? null;
    },
    async insert(sessionId, ownerId, feedback) {
      const { error } = await client.from("practice_feedback").upsert({
        session_id: sessionId,
        owner_id: ownerId,
        transcript_hash: feedback.transcriptHash,
        transcript_entry_count: feedback.transcriptEntryCount,
        data: feedback,
      }, { onConflict: "session_id,transcript_hash", ignoreDuplicates: true });
      if (error) throw new Error("Could not save feedback.");
    },
  };
}

function directory(sessionId: string) {
  if (!isValidSessionId(sessionId)) throw new Error("Invalid session ID.");
  return path.join(process.env.TRANSCRIPT_DIR || path.join(process.cwd(), "data", "transcripts"), "feedback", sessionId);
}

export async function readSavedFeedback(
  sessionId: string, ownerId: string, hash?: string,
): Promise<SavedFeedback | null> {
  if (!isValidSessionId(sessionId) || (hash && !/^[a-f0-9]{64}$/.test(hash)))
    throw new Error("Invalid feedback identifier.");
  if (usesBrowserSessions()) return null;
  let raw: unknown;
  if (usesDatabaseSessions()) raw = await database().read(sessionId, ownerId, hash);
  else {
    const folder = directory(sessionId);
    try {
      const files = hash ? [`${hash}.json`] : (await fs.readdir(folder)).filter(file => /^[a-f0-9]{64}\.json$/.test(file));
      const records = await Promise.all(files.map(async file => JSON.parse(await fs.readFile(path.join(folder, file), "utf8"))));
      const owned = records.filter(record => record.ownerId === ownerId);
      owned.sort((a, b) => b.data.transcriptEntryCount - a.data.transcriptEntryCount || b.data.report.gradedAt.localeCompare(a.data.report.gradedAt));
      raw = owned[0]?.data ?? null;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  if (raw === null) return null;
  if (!isRecord(raw) || !isGradeReport(raw.report) || raw.report.sessionId !== sessionId ||
      typeof raw.transcriptHash !== "string" || !/^[a-f0-9]{64}$/.test(raw.transcriptHash) ||
      (hash !== undefined && raw.transcriptHash !== hash) ||
      !Number.isSafeInteger(raw.transcriptEntryCount) || (raw.transcriptEntryCount as number) < 0 ||
      typeof raw.transcriptUpdatedAt !== "string" || !Number.isFinite(Date.parse(raw.transcriptUpdatedAt)))
    throw new Error("Invalid saved feedback.");
  return raw as unknown as SavedFeedback;
}

export async function saveFeedback(transcript: Transcript, report: GradeReport): Promise<SavedFeedback> {
  if (!transcript.ownerId || report.sessionId !== transcript.sessionId || !isGradeReport(report))
    throw new Error("Feedback must belong to an owned session.");
  const feedback: SavedFeedback = {
    report, transcriptHash: feedbackHash(transcript),
    transcriptEntryCount: transcript.entries.length, transcriptUpdatedAt: transcript.updatedAt,
  };
  if (usesBrowserSessions()) return feedback;
  if (usesDatabaseSessions()) await database().insert(transcript.sessionId, transcript.ownerId, feedback);
  else {
    const folder = directory(transcript.sessionId);
    await fs.mkdir(folder, { recursive: true });
    const temporary = path.join(folder, `${feedback.transcriptHash}.${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, JSON.stringify({ ownerId: transcript.ownerId, data: feedback }), { flag: "wx", mode: 0o600 });
      // A hard link publishes the complete file without overwriting another retry.
      await fs.link(temporary, path.join(folder, `${feedback.transcriptHash}.json`));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    } finally {
      await fs.rm(temporary, { force: true });
    }
  }
  // Concurrent retries return the first saved result for the same snapshot.
  const stored = await readSavedFeedback(transcript.sessionId, transcript.ownerId, feedback.transcriptHash);
  if (!stored) throw new Error("Saved feedback could not be read back.");
  return stored;
}
