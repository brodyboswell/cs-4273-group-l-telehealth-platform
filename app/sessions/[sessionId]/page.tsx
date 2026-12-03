import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { getOwnedTranscript, TranscriptAccessError } from "@/lib/chat/transcriptStore";
import { isValidSessionId } from "@/lib/chat/validation";
import { readSavedFeedback, type SavedFeedback } from "@/lib/grading/feedbackStore";
import { FeedbackReport } from "@/components/session/FeedbackReport";
import { SessionDate, SessionStatus, SessionTranscript } from "@/components/session/SessionLog";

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
  const spoken = transcript.entries.filter(entry => entry.speaker === "learner" || entry.speaker === "virtual_client").length;
  const duration = transcript.endedAt ? Math.max(0, Math.round((Date.parse(transcript.endedAt) - Date.parse(transcript.createdAt)) / 60000)) : null;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-16">
      <Link href="/sessions" className="text-sm text-charcoal/70 underline">← Back to session logs</Link>
      <header className="mt-6 rounded-panel border border-charcoal/15 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="text-2xl font-semibold">{transcript.name || `Practice with ${transcript.personaName}`}</h1>
          <SessionStatus endedAt={transcript.endedAt} />
        </div>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-charcoal/60">Virtual client</dt><dd>{transcript.personaName}{transcript.client ? ` · Age ${transcript.client.age}` : ""}</dd></div>
          <div><dt className="text-charcoal/60">Started</dt><dd><SessionDate value={transcript.createdAt} /></dd></div>
          <div><dt className="text-charcoal/60">Ended</dt><dd>{transcript.endedAt ? <SessionDate value={transcript.endedAt} /> : "No end recorded"}</dd></div>
          <div><dt className="text-charcoal/60">Conversation</dt><dd>{spoken} messages{duration !== null ? ` · ${duration < 1 ? "Less than a minute" : `${duration} min elapsed`}` : ""}</dd></div>
        </dl>
        {transcript.client && <p className="mt-4 whitespace-pre-wrap break-words text-sm text-charcoal/70"><span className="font-semibold">Scenario:</span> {transcript.client.scenario}</p>}
        {!transcript.endedAt && <p className="mt-4 text-xs text-charcoal/60">This session has no recorded end. It may have been left unfinished. This history view is read-only.</p>}
        <div className="mt-5 flex flex-wrap gap-3 text-sm">
          <a href={`/api/transcripts/${sessionId}?format=txt&download=1`} className="rounded-panel border border-charcoal/20 px-3 py-2 hover:bg-cream">Download transcript (.txt)</a>
          <a href={`/api/transcripts/${sessionId}?download=1`} className="rounded-panel border border-charcoal/20 px-3 py-2 hover:bg-cream">Download transcript (.json)</a>
        </div>
      </header>
      <section className="mt-8 rounded-panel border border-charcoal/15 bg-white p-6" aria-labelledby="saved-feedback-title">
        <h2 id="saved-feedback-title" className="mb-4 text-xl font-semibold">Saved feedback</h2>
        {feedbackFailed ? <p role="alert" className="text-sm text-charcoal/70">Saved feedback could not be loaded. Refresh to try again. Your transcript is still available below.</p> : feedback ? <>
          <p className="mb-5 text-xs text-charcoal/60">Generated <SessionDate value={feedback.report.gradedAt} /> · Rubric {feedback.report.rubricVersion} · Assessed through entry #{feedback.transcriptEntryCount}. This is the saved result; opening this page does not regrade the session.</p>
          {transcript.entries.slice(feedback.transcriptEntryCount).some(entry => entry.speaker !== "system") && <p className="mb-5 rounded-panel bg-cream p-3 text-sm">The conversation continued after this feedback was generated. Later entries were not assessed.</p>}
          <FeedbackReport report={feedback.report} />
        </> : <p className="text-sm text-charcoal/70">No feedback was saved for this session. It may predate saved feedback, still be unfinished, or have ended without feedback.</p>}
      </section>
      <section className="mt-8" aria-labelledby="transcript-title">
        <h2 id="transcript-title" className="text-xl font-semibold">Conversation transcript</h2>
        <p className="mb-4 mt-2 text-sm text-charcoal/60">Includes recorded text and voice turns, session events, and available activity details. Voice audio and complete activity replays are not stored here.</p>
        <SessionTranscript transcript={transcript} />
      </section>
    </main>
  );
}
