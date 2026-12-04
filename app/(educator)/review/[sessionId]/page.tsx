import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SessionRecord } from "@/components/session/SessionRecord";
import { readStudentSession } from "@/lib/educator/transcripts";

export const metadata: Metadata = { title: "Student session · Practice Room" };

export default async function StudentSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const session = await readStudentSession(sessionId);
  if (!session) notFound();
  return (
    <SessionRecord
      transcript={session.transcript}
      feedback={session.feedback}
      feedbackFailed={session.feedbackFailed}
      learnerEmail={session.studentLabel}
      backHref="/grades"
      backLabel="Back to grades"
      downloadPath={`/api/educator/transcripts/${sessionId}`}
    />
  );
}
