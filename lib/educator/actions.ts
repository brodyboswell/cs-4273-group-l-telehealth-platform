"use server";

import { revalidatePath } from "next/cache";
import { parseVirtualClient } from "@/lib/chat/clientProfile";
import { RUBRIC_VERSION } from "@/lib/grading/rubric";
import { dbFailure, educatorContext, NOT_ALLOWED, type Failure } from "./server";
import {
  duplicateClientName,
  isAssignmentStatus,
  isUuid,
  MAX_ATTEMPTS,
  parseAttemptSettings,
  parseDueDate,
  parseGrade,
} from "./validation";

type Result<T = object> = ({ ok: true } & T) | Failure;

const INVALID: Failure = { ok: false, message: "That request wasn't valid. Reload the page and try again." };

function refresh(...paths: string[]) {
  for (const path of ["/dashboard", ...paths]) revalidatePath(path);
}

export async function saveClientAction(
  input: unknown,
  clientId?: string | null,
): Promise<Result<{ id: string; name: string }>> {
  const client = parseVirtualClient(input);
  if (!client) return { ok: false, message: "Check the client's details and try again." };
  if (clientId != null && !isUuid(clientId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;

  const table = context.supabase.from("educator_clients");
  const { data, error } = clientId
    ? await table
        .update({ ...client, updated_at: new Date().toISOString() })
        .eq("id", clientId)
        .select("id")
        .maybeSingle()
    : await table
        .insert({ ...client, educator_id: context.userId })
        .select("id")
        .maybeSingle();
  if (error) return dbFailure(error, "Could not save this client. Please try again.");
  if (!data) return { ok: false, message: "This client no longer exists." };
  refresh("/clients");
  return { ok: true, id: data.id, name: client.name };
}

export async function duplicateClientAction(clientId: string): Promise<Result> {
  if (!isUuid(clientId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data: original, error: loadError } = await context.supabase
    .from("educator_clients")
    .select("name, gender, age, scenario, avatar")
    .eq("id", clientId)
    .maybeSingle();
  if (loadError) return dbFailure(loadError, "Could not duplicate this client. Please try again.");
  if (!original) return { ok: false, message: "This client no longer exists." };
  const { error } = await context.supabase
    .from("educator_clients")
    .insert({ ...original, name: duplicateClientName(original.name), educator_id: context.userId });
  if (error) return dbFailure(error, "Could not duplicate this client. Please try again.");
  refresh("/clients");
  return { ok: true };
}

export async function deleteClientAction(clientId: string): Promise<Result> {
  if (!isUuid(clientId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { error } = await context.supabase.from("educator_clients").delete().eq("id", clientId);
  if (error?.code === "23503")
    return { ok: false, message: "This client is used in an assignment. Delete those assignments first." };
  if (error) return dbFailure(error, "Could not delete this client. Please try again.");
  refresh("/clients");
  return { ok: true };
}

export async function removeStudentAction(studentId: string): Promise<Result> {
  if (!isUuid(studentId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { error } = await context.supabase
    .from("roster_students")
    .delete()
    .eq("id", studentId)
    .eq("is_test", false);
  if (error) return dbFailure(error, "Could not remove this student. Please try again.");
  refresh("/students", "/assignments", "/grades");
  return { ok: true };
}

export async function createAssignmentAction(input: {
  classId: unknown;
  clientId: unknown;
  dueDate: unknown;
  studentIds: unknown;
  maxAttempts: unknown;
  gradePolicy: unknown;
}): Promise<Result> {
  if (!isUuid(input.classId)) return { ok: false, message: "Choose a class." };
  if (!isUuid(input.clientId)) return { ok: false, message: "Choose a client to assign." };
  const due = parseDueDate(input.dueDate);
  if (!due.ok) return due;
  const settings = parseAttemptSettings(input.maxAttempts, input.gradePolicy);
  if (!settings.ok) return settings;
  const studentIds = Array.isArray(input.studentIds) ? [...new Set(input.studentIds)] : [];
  if (studentIds.length === 0) return { ok: false, message: "Choose at least one student." };
  if (studentIds.length > 500 || !studentIds.every(isUuid)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const fallback = "Could not create this assignment. Please try again.";

  const { data: classRow, error: classError } = await context.supabase
    .from("classes")
    .select("archived_at")
    .eq("id", input.classId)
    .eq("educator_id", context.userId)
    .maybeSingle();
  if (classError) return dbFailure(classError, fallback);
  if (!classRow) return { ok: false, message: "This class no longer exists." };
  if (classRow.archived_at) return { ok: false, message: "This class is archived. Restore it to add assignments." };

  const { data: members, error: memberError } = await context.supabase
    .from("class_members")
    .select("student_id")
    .eq("class_id", input.classId)
    .in("student_id", studentIds);
  if (memberError) return dbFailure(memberError, fallback);
  if ((members ?? []).length !== studentIds.length)
    return { ok: false, message: "Some selected students aren't in this class. Reload the page and try again." };

  const { data: assignment, error } = await context.supabase
    .from("assignments")
    .insert({
      client_id: input.clientId,
      class_id: input.classId,
      due_date: due.date,
      max_attempts: settings.maxAttempts,
      grade_policy: settings.gradePolicy,
      educator_id: context.userId,
    })
    .select("id")
    .single();
  if (error) return dbFailure(error, fallback);

  const { error: linkError } = await context.supabase.from("assignment_students").insert(
    studentIds.map((studentId) => ({
      assignment_id: assignment.id,
      student_id: studentId,
      educator_id: context.userId,
    })),
  );
  if (linkError) {
    // PostgREST requests are not transactional, so undo the half-created assignment.
    await context.supabase.from("assignments").delete().eq("id", assignment.id);
    return dbFailure(linkError, "Could not assign these students. Please try again.");
  }
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}

export async function deleteAssignmentAction(assignmentId: string): Promise<Result> {
  if (!isUuid(assignmentId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { error } = await context.supabase.from("assignments").delete().eq("id", assignmentId);
  if (error) return dbFailure(error, "Could not delete this assignment. Please try again.");
  refresh("/assignments", "/students", "/grades", "/classes");
  return { ok: true };
}

export async function updateAttemptSettingsAction(
  assignmentId: string,
  maxAttempts: unknown,
  gradePolicy: unknown,
): Promise<Result> {
  if (!isUuid(assignmentId)) return INVALID;
  const settings = parseAttemptSettings(maxAttempts, gradePolicy);
  if (!settings.ok) return settings;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignments")
    .update({ max_attempts: settings.maxAttempts, grade_policy: settings.gradePolicy })
    .eq("id", assignmentId)
    .select("id");
  if (error) return dbFailure(error, "Could not update the attempt settings. Please try again.");
  if (!data?.length) return { ok: false, message: "This assignment no longer exists." };
  refresh("/assignments", "/students", "/grades", "/classes");
  return { ok: true };
}

export async function updateAssignmentStatusAction(
  assignmentId: string,
  studentId: string,
  status: unknown,
): Promise<Result> {
  if (!isAssignmentStatus(status) || !isUuid(assignmentId) || !isUuid(studentId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignment_students")
    .update({ status, completed_at: status === "completed" ? new Date().toISOString() : null })
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .select("student_id");
  if (error) return dbFailure(error, "Could not update this status. Please try again.");
  if (!data?.length) return { ok: false, message: "This assignment no longer exists." };
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}

/**
 * Grades one attempt. Without an attemptId, records a grade with no practice
 * session as a new attempt; only the test student allows that, because real
 * students' attempts come from their sessions.
 */
export async function saveGradeAction(
  target: { attemptId: string } | { assignmentId: string; studentId: string },
  input: unknown,
): Promise<Result> {
  const grade = parseGrade(input);
  if (!grade.ok) return grade;
  const values = {
    scores: grade.scores,
    feedback: grade.feedback,
    rubric_version: RUBRIC_VERSION,
    graded_at: new Date().toISOString(),
  };
  const fallback = "Could not save this grade. Please try again.";
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;

  if ("attemptId" in target) {
    if (!isUuid(target.attemptId)) return INVALID;
    const { data, error } = await context.supabase
      .from("assignment_attempts")
      .update(values)
      .eq("id", target.attemptId)
      .select("id");
    if (error) return dbFailure(error, fallback);
    if (!data?.length) return { ok: false, message: "This attempt no longer exists." };
  } else {
    if (!isUuid(target.assignmentId) || !isUuid(target.studentId)) return INVALID;
    const { data: student, error: studentError } = await context.supabase
      .from("roster_students")
      .select("is_test")
      .eq("id", target.studentId)
      .maybeSingle();
    if (studentError) return dbFailure(studentError, fallback);
    if (student?.is_test !== true)
      return { ok: false, message: "Grade this student after they finish a practice session." };
    const { count, error: countError } = await context.supabase
      .from("assignment_attempts")
      .select("id", { count: "exact", head: true })
      .eq("assignment_id", target.assignmentId)
      .eq("student_id", target.studentId);
    if (countError) return dbFailure(countError, fallback);
    const number = (count ?? 0) + 1;
    if (number > MAX_ATTEMPTS) return { ok: false, message: `An assignment can have at most ${MAX_ATTEMPTS} attempts.` };
    const { error } = await context.supabase.from("assignment_attempts").insert({
      ...values,
      assignment_id: target.assignmentId,
      student_id: target.studentId,
      educator_id: context.userId,
      attempt_number: number,
      completed_at: values.graded_at,
    });
    if (error) return dbFailure(error, fallback);
    await context.supabase
      .from("assignment_students")
      .update({ status: "completed", completed_at: values.graded_at })
      .eq("assignment_id", target.assignmentId)
      .eq("student_id", target.studentId)
      .neq("status", "completed");
  }
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}

export async function clearGradeAction(attemptId: string): Promise<Result> {
  if (!isUuid(attemptId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignment_attempts")
    .update({ scores: null, feedback: null, rubric_version: null, graded_at: null })
    .eq("id", attemptId)
    .select("id");
  if (error) return dbFailure(error, "Could not clear this grade. Please try again.");
  if (!data?.length) return { ok: false, message: "This attempt no longer exists." };
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}
