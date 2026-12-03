import { auth } from "@/lib/auth/server";
import { adminData, UnsupportedSessionError } from "@/lib/admin/store";
import { jsonError } from "@/lib/chat/http";
import { isValidSessionId } from "@/lib/chat/validation";
import { usesDatabaseSessions } from "@/lib/chat/storageMode";
import { formatTranscriptText } from "@/lib/chat/transcriptStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    if (!await auth.getAdminUser()) return jsonError(403, "Administrator access is required.");
    if (!usesDatabaseSessions()) return jsonError(503, "Administrator session review needs Supabase storage.");
    const { sessionId } = await params;
    if (!isValidSessionId(sessionId)) return jsonError(400, "Invalid session ID.");
    const record = await adminData.readSession(sessionId);
    if (!record) return jsonError(404, "Transcript not found.");
    const url = new URL(request.url);
    const text = url.searchParams.get("format") === "txt";
    const headers: Record<string, string> = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" };
    if (url.searchParams.get("download") === "1") headers["content-disposition"] = `attachment; filename="transcript-${sessionId}.${text ? "txt" : "json"}"`;
    return text ? new Response(formatTranscriptText(record.transcript), { headers: { ...headers, "content-type": "text/plain; charset=utf-8" } }) : Response.json(record.transcript, { headers });
  } catch (error) {
    if (error instanceof UnsupportedSessionError) return jsonError(422, "This saved session needs review before it can be downloaded.");
    return jsonError(500, "Could not load the transcript. Please try again.");
  }
}
