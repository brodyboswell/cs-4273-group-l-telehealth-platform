import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getOwnedTranscript, TranscriptAccessError } from "@/lib/chat/transcriptStore";
import { isValidSessionId } from "@/lib/chat/validation";
import { readSavedFeedback, type SavedFeedback } from "@/lib/grading/feedbackStore";
import { SessionRecord } from "@/components/session/SessionRecord";

export const metadata: Metadata = { title: "Session detail · Practice Room" };

export default async function SessionLogPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  const { sessionId } = await params;
  if (!isValidSessionId(sessionId)) notFound();
  const transcript = await getOwnedTranscript(sessionId, user.id).catch(error => {
    if (error instanceof TranscriptAccessError) notFound();
    throw error;
  });
  let feedback: SavedFeedback | null = null;
  let feedbackFailed = false;
  try { feedback = await readSavedFeedback(sessionId, user.id); }
  catch { feedbackFailed = true; }
  return <SessionRecord transcript={transcript} feedback={feedback} feedbackFailed={feedbackFailed} />;
}
