/**
 * Where practice-session transcripts live (PRACTICE_STORAGE):
 * - "file": JSON files on the server (local development; the default locally).
 * - "browser": the active conversation stays in sessionStorage (the default on
 *   Vercel when PRACTICE_STORAGE is not set). No server copy; no voice.
 * - "supabase": the practice_transcripts table (supabase/migrations/), written
 *   only by the server with SUPABASE_SECRET_KEY. Works on Vercel and lets the
 *   hosted voice agent share the transcript.
 */
export type PracticeStorage = "file" | "browser" | "supabase";

export function practiceStorage(): PracticeStorage {
  const configured = process.env.PRACTICE_STORAGE;
  if (configured === "file" || configured === "browser" || configured === "supabase")
    return configured;
  return process.env.VERCEL === "1" ? "browser" : "file";
}

/** Hosted prototype sessions stay in the browser unless a server store is configured. */
export function usesBrowserSessions(): boolean {
  return practiceStorage() === "browser";
}

export function usesDatabaseSessions(): boolean {
  return practiceStorage() === "supabase";
}
