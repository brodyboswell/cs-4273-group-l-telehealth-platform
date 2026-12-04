import { effectiveRole } from "@/lib/auth/authTypes";
import { auth } from "@/lib/auth/server";
import { jsonError } from "@/lib/chat/http";
import {
  endPracticeSession,
  TranscriptAccessError,
} from "@/lib/chat/transcriptStore";
import { isValidSessionId } from "@/lib/chat/validation";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import { completeAssignmentSession, isAssignmentSession } from "@/lib/student/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ sessionId: string }> },
) {
  const user = await auth.getUser();
  if (!user) return jsonError(401, "Please log in to continue.");
  const { sessionId } = await params;
  if (!isValidSessionId(sessionId))
    return jsonError(400, "Invalid session ID.");
  let endedAt: string | undefined;
  let freePractice = false;
  try {
    if (usesBrowserSessions()) endedAt = new Date().toISOString();
    else {
      const transcript = await endPracticeSession(sessionId, user.id);
      endedAt = transcript.endedAt;
      // Students' assignment sessions always carry the assigned client; free practice never does.
      freePractice = !transcript.client;
    }
  } catch (error) {
    if (error instanceof TranscriptAccessError)
      return jsonError(404, "Transcript not found.");
    console.error("[sessions] could not end session:", error);
    return jsonError(500, "Could not end your session. Please try again.");
  }
  const headers = { "cache-control": "no-store" };
  if (effectiveRole(user) !== "student") return Response.json({ endedAt }, { headers });
  if (freePractice) return Response.json({ endedAt, returnTo: "/courses" }, { headers });

  // Ending again is harmless, so a retry after this failure finishes the assignment.
  const supabase = await createClient();
  try {
    const classId = await completeAssignmentSession(supabase, sessionId);
    return Response.json({ endedAt, returnTo: classId ? `/courses/${classId}` : "/courses" }, { headers });
  } catch (error) {
    // Only an assignment attempt has anything left to mark complete.
    const linked = await isAssignmentSession(supabase, sessionId).catch(() => true);
    if (!linked) return Response.json({ endedAt, returnTo: "/courses" }, { headers });
    console.error("[sessions] could not complete assignment:", error);
    return jsonError(
      500,
      "Your session ended, but your assignment couldn't be marked complete. Select End session again to retry.",
    );
  }
}
