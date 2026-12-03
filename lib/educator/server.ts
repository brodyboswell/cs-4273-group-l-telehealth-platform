import { hasAccountApproval } from "@/lib/auth/approval";
import { effectiveRole } from "@/lib/auth/authTypes";
import { createClient } from "@/lib/supabase/server";

export const SETUP_REQUIRED_MESSAGE =
  "The educator tables haven't been set up in Supabase yet. Run supabase/migrations/20261201000000_educator_workspace.sql in the Supabase SQL Editor, then reload.";

export type Failure = { ok: false; message: string; setupRequired?: boolean };

export async function educatorContext() {
  const supabase = await createClient();
  // Validate with Supabase rather than trusting a user object from cookies.
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || effectiveRole(data.user) !== "educator") return null;
  // Server actions can be posted to any route, including public ones middleware doesn't gate.
  try {
    if (!(await hasAccountApproval(supabase, data.user.id))) return null;
  } catch {
    return null;
  }
  return { supabase, userId: data.user.id };
}

export const NOT_ALLOWED: Failure = {
  ok: false,
  message: "Please log in with an approved educator account to continue.",
};

/** Maps database errors to messages an educator can act on, without leaking details. */
export function dbFailure(
  error: { code?: string; message?: string } | null,
  fallback: string,
  status?: number,
): Failure {
  const code = error?.code;
  // 42P01: missing table in Postgres; PGRST205: table missing from the API schema cache.
  // HEAD requests carry no error body, so a missing table shows up only as a 404.
  if (code === "42P01" || code === "PGRST205" || status === 404)
    return { ok: false, message: SETUP_REQUIRED_MESSAGE, setupRequired: true };
  return { ok: false, message: fallback };
}
