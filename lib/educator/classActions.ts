"use server";

import { revalidatePath } from "next/cache";
import { profileDisplayName, readEducatorProfile } from "@/lib/auth/profile";
import { ensureTestStudent } from "./queries";
import { dbFailure, educatorContext, NOT_ALLOWED, type Failure } from "./server";
import { generateClassCode, isUuid, parseClassName } from "./validation";

type Result<T = object> = ({ ok: true } & T) | Failure;

const INVALID: Failure = { ok: false, message: "That request wasn't valid. Reload the page and try again." };
const GONE: Failure = { ok: false, message: "This class no longer exists." };

function refresh(classId?: string) {
  for (const path of ["/dashboard", "/classes", "/students", "/assignments", "/grades"]) revalidatePath(path);
  if (classId) revalidatePath(`/classes/${classId}`);
}

export async function createClassAction(name: unknown): Promise<Result<{ id: string; code: string }>> {
  const parsed = parseClassName(name);
  if (!parsed.ok) return parsed;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const profile = readEducatorProfile(context.user);
  const fallback = "Could not create this class. Please try again.";

  let created: { id: string; code: string } | null = null;
  // Codes are random, so retry the rare collision with an existing class.
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    const { data, error } = await context.supabase
      .from("classes")
      .insert({
        name: parsed.name,
        code: generateClassCode(),
        instructor_name: profile ? profileDisplayName(profile) : null,
        educator_id: context.userId,
      })
      .select("id, code")
      .single();
    if (error?.code === "23505") continue;
    if (error) return dbFailure(error, fallback);
    created = data;
  }
  if (!created) return { ok: false, message: fallback };

  // The test student joins every class so educators can try assignments on it.
  const testStudent = await ensureTestStudent(context);
  if (testStudent.ok) {
    const { error } = await context.supabase
      .from("class_members")
      .insert({ class_id: created.id, student_id: testStudent.id, educator_id: context.userId });
    if (error) console.warn("[classes] could not add the test student:", error.code);
  }
  refresh(created.id);
  return { ok: true, id: created.id, code: created.code };
}

async function updateClass(classId: string, values: Record<string, unknown>, fallback: string): Promise<Result> {
  if (!isUuid(classId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .update(values)
    .eq("id", classId)
    .eq("educator_id", context.userId)
    .select("id");
  if (error) return dbFailure(error, fallback);
  if (!data?.length) return GONE;
  refresh(classId);
  return { ok: true };
}

export async function renameClassAction(classId: string, name: unknown): Promise<Result> {
  const parsed = parseClassName(name);
  if (!parsed.ok) return parsed;
  return updateClass(classId, { name: parsed.name }, "Could not rename this class. Please try again.");
}

export async function setClassJoiningAction(classId: string, open: unknown): Promise<Result> {
  if (typeof open !== "boolean") return INVALID;
  return updateClass(classId, { joining_open: open }, "Could not change joining for this class. Please try again.");
}

export async function setClassArchivedAction(classId: string, archived: unknown): Promise<Result> {
  if (typeof archived !== "boolean") return INVALID;
  return updateClass(
    classId,
    archived ? { archived_at: new Date().toISOString(), joining_open: false } : { archived_at: null },
    archived ? "Could not archive this class. Please try again." : "Could not restore this class. Please try again.",
  );
}

export async function regenerateClassCodeAction(classId: string): Promise<Result<{ code: string }>> {
  if (!isUuid(classId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const fallback = "Could not make a new code. Please try again.";
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateClassCode();
    const { data, error } = await context.supabase
      .from("classes")
      .update({ code })
      .eq("id", classId)
      .eq("educator_id", context.userId)
      .select("id");
    if (error?.code === "23505") continue;
    if (error) return dbFailure(error, fallback);
    if (!data?.length) return GONE;
    refresh(classId);
    return { ok: true, code };
  }
  return { ok: false, message: fallback };
}

export async function deleteClassAction(classId: string): Promise<Result> {
  if (!isUuid(classId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .delete()
    .eq("id", classId)
    .eq("educator_id", context.userId)
    .select("id");
  if (error?.code === "23503")
    return {
      ok: false,
      message: "This class has assignments. Archive it to keep its grades, or delete its assignments first.",
    };
  if (error) return dbFailure(error, "Could not delete this class. Please try again.");
  if (!data?.length) return GONE;
  refresh();
  return { ok: true };
}

/** Removes a student from one class. Their attempts and grades stay with the assignments. */
export async function removeClassMemberAction(classId: string, studentId: string): Promise<Result> {
  if (!isUuid(classId) || !isUuid(studentId)) return INVALID;
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("class_members")
    .delete()
    .eq("class_id", classId)
    .eq("student_id", studentId)
    .select("student_id");
  if (error) return dbFailure(error, "Could not remove this student from the class. Please try again.");
  if (!data?.length) return { ok: false, message: "This student is no longer in the class." };
  refresh(classId);
  return { ok: true };
}
