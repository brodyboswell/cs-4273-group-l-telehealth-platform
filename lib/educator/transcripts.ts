import "server-only";
import { isPersonGender } from "@/lib/auth/profile";
import type { Transcript } from "@/lib/chat/types";
import { readTranscript } from "@/lib/chat/transcriptStore";
import { isValidSessionId } from "@/lib/chat/validation";
import { readSavedFeedback, type SavedFeedback } from "@/lib/grading/feedbackStore";
import { educatorContext } from "./server";
import { studentLabel } from "./validation";

export interface StudentSession {
  transcript: Transcript;
  feedback: SavedFeedback | null;
  feedbackFailed: boolean;
  studentLabel: string;
}

/**
 * A student's assignment session, for the educator who assigned it. The
 * attempt row is read under row-level security, so it exists only for that
 * educator; the transcript must also belong to the student account linked to
 * the roster entry, so a session ID copied into another attempt reveals nothing.
 */
export async function readStudentSession(sessionId: string): Promise<StudentSession | null> {
  if (!isValidSessionId(sessionId)) return null;
  const context = await educatorContext();
  if (!context) return null;
  const { data, error } = await context.supabase
    .from("assignment_attempts")
    .select("student:roster_students(email, student_name, student_gender, user_id)")
    .eq("session_id", sessionId)
    .eq("educator_id", context.userId)
    .maybeSingle();
  if (error) throw new Error(`Could not look up this attempt (${error.code}).`);
  const student = Array.isArray(data?.student) ? data.student[0] : data?.student;
  if (!student || typeof student.user_id !== "string") return null;

  const transcript = await readTranscript(sessionId);
  if (!transcript || transcript.ownerId !== student.user_id) return null;

  let feedback: SavedFeedback | null = null;
  let feedbackFailed = false;
  try {
    feedback = await readSavedFeedback(sessionId, student.user_id);
  } catch {
    feedbackFailed = true;
  }
  return {
    transcript,
    feedback,
    feedbackFailed,
    studentLabel: [
      studentLabel({
        name: typeof student.student_name === "string" && student.student_name ? student.student_name : null,
        email: String(student.email),
      }),
      isPersonGender(student.student_gender) ? student.student_gender : null,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
