"use server";

import { revalidatePath } from "next/cache";
import { parseVirtualClient } from "@/lib/chat/clientProfile";
import { RUBRIC_VERSION } from "@/lib/grading/rubric";
import { dbFailure, educatorContext, NOT_ALLOWED, type Failure } from "./server";
import {
  duplicateClientName,
  isAssignmentStatus,
  isUuid,
  parseDueDate,
  parseGrade,
  parseStudentEmail,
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

export async function addStudentAction(email: unknown): Promise<Result> {
  const parsed = parseStudentEmail(email);
  if (!parsed.ok) return parsed;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { error } = await context.supabase
    .from("roster_students")
    .insert({ email: parsed.email, educator_id: context.userId });
  if (error?.code === "23505") return { ok: false, message: "That student is already on your roster." };
  if (error) return dbFailure(error, "Could not add this student. Please try again.");
  refresh("/students");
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
  clientId: unknown;
  dueDate: unknown;
  studentIds: unknown;
}): Promise<Result> {
  if (!isUuid(input.clientId)) return { ok: false, message: "Choose a client to assign." };
  const due = parseDueDate(input.dueDate);
  if (!due.ok) return due;
  const studentIds = Array.isArray(input.studentIds) ? [...new Set(input.studentIds)] : [];
  if (studentIds.length === 0) return { ok: false, message: "Choose at least one student." };
  if (studentIds.length > 500 || !studentIds.every(isUuid)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;

  const { data: assignment, error } = await context.supabase
    .from("assignments")
    .insert({ client_id: input.clientId, due_date: due.date, educator_id: context.userId })
    .select("id")
    .single();
  if (error) return dbFailure(error, "Could not create this assignment. Please try again.");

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
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}

async function updateProgress(
  assignmentId: string,
  studentId: string,
  values: Record<string, unknown>,
  fallback: string,
): Promise<Result> {
  if (!isUuid(assignmentId) || !isUuid(studentId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignment_students")
    .update(values)
    .eq("assignment_id", assignmentId)
    .eq("student_id", studentId)
    .select("student_id");
  if (error) return dbFailure(error, fallback);
  if (!data?.length) return { ok: false, message: "This assignment no longer exists." };
  refresh("/assignments", "/students", "/grades");
  return { ok: true };
}

export async function updateAssignmentStatusAction(
  assignmentId: string,
  studentId: string,
  status: unknown,
): Promise<Result> {
  if (!isAssignmentStatus(status)) return INVALID;
  return updateProgress(
    assignmentId,
    studentId,
    { status, completed_at: status === "completed" ? new Date().toISOString() : null },
    "Could not update this status. Please try again.",
  );
}

export async function saveGradeAction(
  assignmentId: string,
  studentId: string,
  input: unknown,
): Promise<Result> {
  const grade = parseGrade(input);
  if (!grade.ok) return grade;
  return updateProgress(
    assignmentId,
    studentId,
    {
      scores: grade.scores,
      feedback: grade.feedback,
      rubric_version: RUBRIC_VERSION,
      graded_at: new Date().toISOString(),
    },
    "Could not save this grade. Please try again.",
  );
}

export async function clearGradeAction(assignmentId: string, studentId: string): Promise<Result> {
  return updateProgress(
    assignmentId,
    studentId,
    { scores: null, feedback: null, rubric_version: null, graded_at: null },
    "Could not clear this grade. Please try again.",
  );
}
