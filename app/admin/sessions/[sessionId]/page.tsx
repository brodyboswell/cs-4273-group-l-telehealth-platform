import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { adminData, UnsupportedSessionError } from "@/lib/admin/store";
import { isValidSessionId } from "@/lib/chat/validation";
import { usesDatabaseSessions } from "@/lib/chat/storageMode";
import { readSavedFeedback, type SavedFeedback } from "@/lib/grading/feedbackStore";
import { SessionRecord } from "@/components/session/SessionRecord";

export default async function AdminSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  if (!await auth.getAdminUser()) notFound();
  const { sessionId } = await params;
  if (!isValidSessionId(sessionId) || !usesDatabaseSessions()) notFound();
  let record;
  try { record = await adminData.readSession(sessionId); }
  catch (error) {
    if (!(error instanceof UnsupportedSessionError)) throw error;
    return <main className="pt-7">
      <Link href="/admin/sessions" className="text-sm underline">← Back to all sessions</Link>
      <h1 className="mt-6 text-2xl font-semibold">This session needs review</h1>
      <p className="mt-3 text-sm text-charcoal/70">The saved record uses an unsupported or invalid format, so it cannot be displayed as a conversation. Other session logs are still available.</p>
      <p className="mt-3 break-all text-sm">Session ID: <code>{sessionId}</code></p>
      <p className="mt-3 text-sm text-charcoal/70">A project administrator can find this ID in Supabase’s practice_transcripts table to inspect the original record.</p>
    </main>;
  }
  if (!record) notFound();
  let feedback: SavedFeedback | null = null;
  let feedbackFailed = false;
  if (record.transcript.ownerId) {
    try { feedback = await readSavedFeedback(sessionId, record.transcript.ownerId); }
    catch { feedbackFailed = true; }
  }
  return <SessionRecord transcript={record.transcript} learnerEmail={record.learnerEmail} feedback={feedback} feedbackFailed={feedbackFailed} backHref="/admin/sessions" backLabel="Back to all sessions" downloadPath={`/api/admin/transcripts/${sessionId}`} />;
}
