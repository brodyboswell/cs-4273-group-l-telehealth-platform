import type { SupabaseClient } from "@supabase/supabase-js";
import { hasAccountApproval } from "@/lib/auth/approval";
import { effectiveRole } from "@/lib/auth/authTypes";
import { createClient } from "@/lib/supabase/server";

export type StudentFailure = { ok: false; message: string };

export const STUDENT_NOT_ALLOWED: StudentFailure = {
  ok: false,
  message: "Please log in with an approved student account to continue.",
};

export async function studentContext() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || effectiveRole(data.user) !== "student") return null;
  // Server actions can be posted to any route, including public ones middleware doesn't gate.
  try {
    if (!(await hasAccountApproval(supabase, data.user.id))) return null;
  } catch {
    return null;
  }
  return { supabase, userId: data.user.id };
}

const MISSING_SCHEMA_CODES = new Set(["42P01", "42703", "42883", "PGRST200", "PGRST202", "PGRST204", "PGRST205"]);

/** A site without the classes migration has no classes, so students there simply haven't joined one. */
export function isMissingSchema(error: { code?: string } | null): boolean {
  return !!error?.code && MISSING_SCHEMA_CODES.has(error.code);
}

/** Students can't run migrations, so a missing schema gets a message to pass on instead. */
export function studentDbFailure(error: { code?: string } | null, fallback: string): StudentFailure {
  if (isMissingSchema(error))
    return {
      ok: false,
      message: "You can't join a class here yet. Check with your educator, and use free practice in the meantime.",
    };
  return { ok: false, message: fallback };
}

/**
 * The client for one of the signed-in student's assignments and whether it can
 * be started now, or null when it isn't theirs. Row-level security returns only
 * the student's own progress and attempt rows, so no owner filter is needed.
 */
export async function loadAssignedClient(supabase: SupabaseClient, assignmentId: string) {
  const { data, error } = await supabase
    .from("assignment_students")
    .select(
      "status, assignment:assignments(max_attempts, class:classes(archived_at), client:educator_clients(name, gender, age, scenario, avatar), assignment_attempts(completed_at))",
    )
    .eq("assignment_id", assignmentId)
    .maybeSingle();
  if (error) throw new Error(`Could not load the assignment: ${error.message}`);
  if (!data) return null;
  const assignment = first(data.assignment);
  if (!assignment) return null;
  const attempts = Array.isArray(assignment.assignment_attempts)
    ? (assignment.assignment_attempts as Record<string, unknown>[])
    : [];
  const hasOpenAttempt = attempts.some((attempt) => attempt.completed_at === null);
  const maxAttempts = Number.isInteger(assignment.max_attempts) ? Number(assignment.max_attempts) : 1;
  return {
    client: first(assignment.client),
    archived: typeof first(assignment.class)?.archived_at === "string",
    attemptsLeft: hasOpenAttempt || attempts.length < maxAttempts,
  };
}

export type StartOutcome = "started" | "no_attempts_left" | "archived" | "not_found";

function first(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value;
  return typeof row === "object" && row !== null ? (row as Record<string, unknown>) : null;
}

export async function linkAssignmentSession(
  supabase: SupabaseClient,
  assignmentId: string,
  sessionId: string,
): Promise<StartOutcome> {
  const { data, error } = await supabase.rpc("start_assignment_session", {
    p_assignment_id: assignmentId,
    p_session_id: sessionId,
  });
  if (error) throw new Error(`Could not link the session to the assignment: ${error.message}`);
  return data === "started" || data === "no_attempts_left" || data === "archived" ? data : "not_found";
}

/**
 * Whether this session is one of the student's assignment attempts. A site
 * without the classes migration has no assignments, so its sessions aren't.
 */
export async function isAssignmentSession(supabase: SupabaseClient, sessionId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("assignment_attempts")
    .select("id")
    .eq("session_id", sessionId)
    .limit(1);
  if (isMissingSchema(error)) return false;
  if (error) throw new Error(`Could not look up the session's assignment: ${error.message}`);
  return (data ?? []).length > 0;
}

/** Marks the session's assignment completed; returns its class id, or null when it isn't an assignment. */
export async function completeAssignmentSession(
  supabase: SupabaseClient,
  sessionId: string,
): Promise<string | null> {
  const { data, error } = await supabase.rpc("complete_assignment_session", { p_session_id: sessionId });
  if (error) throw new Error(`Could not complete the assignment: ${error.message}`);
  return typeof data === "string" ? data : null;
}
