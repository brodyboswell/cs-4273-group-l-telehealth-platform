import { jsonError } from "@/lib/chat/http";
import { formatTranscriptText } from "@/lib/chat/transcriptStore";
import { readStudentSession } from "@/lib/educator/transcripts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  try {
    const { sessionId } = await params;
    const session = await readStudentSession(sessionId);
    if (!session) return jsonError(404, "Transcript not found.");
    const url = new URL(request.url);
    const text = url.searchParams.get("format") === "txt";
    const headers: Record<string, string> = { "cache-control": "private, no-store", "referrer-policy": "no-referrer" };
    if (url.searchParams.get("download") === "1")
      headers["content-disposition"] = `attachment; filename="transcript-${sessionId}.${text ? "txt" : "json"}"`;
    return text
      ? new Response(formatTranscriptText(session.transcript), {
          headers: { ...headers, "content-type": "text/plain; charset=utf-8" },
        })
      : Response.json(session.transcript, { headers });
  } catch {
    return jsonError(500, "Could not load the transcript. Please try again.");
  }
}
