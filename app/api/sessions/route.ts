import { effectiveRole } from "@/lib/auth/authTypes";
import { auth } from "@/lib/auth/server";
import { jsonError } from "@/lib/chat/http";
import { createPracticeSession } from "@/lib/chat/transcriptStore";
import { isRecord, MAX_SESSION_NAME_LENGTH } from "@/lib/chat/validation";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import { parseVirtualClient, type VirtualClient } from "@/lib/chat/clientProfile";
import { isUuid } from "@/lib/educator/validation";
import { linkAssignmentSession, loadAssignedClient } from "@/lib/student/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const user = await auth.getUser();
  if (!user) return jsonError(401, "Please log in to continue.");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "Request body must be JSON.");
  }
  if (
    !isRecord(body) ||
    typeof body.requestId !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      body.requestId,
    )
  )
    return jsonError(400, "A valid start request ID is required.");
  if (
    body.name !== undefined &&
    (typeof body.name !== "string" ||
      body.name.trim().length > MAX_SESSION_NAME_LENGTH)
  )
    return jsonError(
      400,
      `Session names must be ${MAX_SESSION_NAME_LENGTH} characters or fewer.`,
    );

  // Students practice with clients their educator assigned, so the client
  // comes from the assignment rather than the request. Free practice uses the
  // default client and isn't linked to any assignment.
  const isStudent = effectiveRole(user) === "student";
  const assignmentId = isUuid(body.assignmentId) ? body.assignmentId : null;
  const freePractice = isStudent && !assignmentId && body.practice === true;
  if (isStudent && !assignmentId && !freePractice)
    return jsonError(403, "Start practice sessions from your Courses page.");
  const supabase = isStudent && assignmentId ? await createClient() : null;
  let client: VirtualClient | null | undefined;
  if (freePractice) {
    client = undefined;
  } else if (supabase && assignmentId) {
    try {
      const assigned = await loadAssignedClient(supabase, assignmentId);
      if (!assigned) return jsonError(404, "This assignment isn't available.");
      if (assigned.archived)
        return jsonError(409, "This class is archived, so its assignments can't be started.");
      if (!assigned.attemptsLeft)
        return jsonError(409, "You've used all of your attempts for this assignment.");
      client = parseVirtualClient(assigned.client);
      if (!client) return jsonError(404, "This assignment isn't available.");
    } catch (error) {
      console.error("[sessions] could not load assignment:", error);
      return jsonError(500, "Could not start your session. Please try again.");
    }
  } else {
    client = body.client === undefined ? undefined : parseVirtualClient(body.client);
    if (client === null)
      return jsonError(
        400,
        "The virtual client profile is incomplete or invalid. Go back and check each field.",
      );
  }

  try {
    const transcript = await createPracticeSession(
      user.id,
      typeof body.name === "string" ? body.name.trim() : "",
      body.requestId,
      client,
    );
    if (supabase && assignmentId) {
      const outcome = await linkAssignmentSession(supabase, assignmentId, transcript.sessionId);
      if (outcome !== "started")
        return jsonError(
          409,
          outcome === "no_attempts_left"
            ? "You've used all of your attempts for this assignment."
            : outcome === "archived"
              ? "This class is archived, so its assignments can't be started."
              : "This assignment can't be started right now. Reload your course page.",
        );
    }
    return Response.json(
      {
        sessionId: transcript.sessionId,
        ...(usesBrowserSessions() ? { transcript } : {}),
      },
      {
        status: 201,
        headers: { "cache-control": "no-store" },
      },
    );
  } catch (error) {
    console.error("[sessions] could not start session:", error);
    return jsonError(500, "Could not start your session. Please try again.");
  }
}
