import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { adminData } from "@/lib/admin/store";
import { isValidSessionId } from "@/lib/chat/validation";
import { usesDatabaseSessions } from "@/lib/chat/storageMode";
import { readSavedFeedback, type SavedFeedback } from "@/lib/grading/feedbackStore";
import { SessionRecord } from "@/components/session/SessionRecord";

export default async function AdminSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  if (!await auth.getAdminUser()) notFound();
  const { sessionId } = await params;
  if (!isValidSessionId(sessionId) || !usesDatabaseSessions()) notFound();
  const record = await adminData.readSession(sessionId);
  if (!record) notFound();
  let feedback: SavedFeedback | null = null;
  let feedbackFailed = false;
  if (record.transcript.ownerId) {
    try { feedback = await readSavedFeedback(sessionId, record.transcript.ownerId); }
    catch { feedbackFailed = true; }
  }
  return <SessionRecord transcript={record.transcript} learnerEmail={record.learnerEmail} feedback={feedback} feedbackFailed={feedbackFailed} backHref="/admin/sessions" backLabel="Back to all sessions" downloadPath={`/api/admin/transcripts/${sessionId}`} />;
}
