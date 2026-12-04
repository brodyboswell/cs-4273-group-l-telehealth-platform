"use server";

import { revalidatePath } from "next/cache";
import { parseStudentProfile, type StudentProfileErrors } from "@/lib/auth/profile";
import { CLASS_CODE_LENGTH, normalizeClassCode } from "@/lib/educator/validation";
import { STUDENT_NOT_ALLOWED, studentContext, studentDbFailure, type StudentFailure } from "./server";

type JoinResult = { ok: true; classId: string; className: string; alreadyMember: boolean } | StudentFailure;

export async function joinClassAction(code: unknown): Promise<JoinResult> {
  const normalized = normalizeClassCode(code);
  if (!normalized)
    return { ok: false, message: `Class codes are ${CLASS_CODE_LENGTH} letters and numbers, like K7MPQ2.` };
  const context = await studentContext();
  if (!context) return STUDENT_NOT_ALLOWED;
  const { data, error } = await context.supabase.rpc("join_class", { p_code: normalized });
  if (error?.code === "42501") return STUDENT_NOT_ALLOWED;
  if (error) return studentDbFailure(error, "Could not join this class. Please try again.");
  const row = Array.isArray(data) ? data[0] : null;
  if (!row || typeof row.joined_class_id !== "string")
    return { ok: false, message: "No class uses that code. Check it with your educator and try again." };
  if (row.outcome === "closed")
    return {
      ok: false,
      message: `${String(row.joined_class_name)} isn't accepting new students right now. Ask your educator to open joining.`,
    };
  revalidatePath("/courses");
  return {
    ok: true,
    classId: row.joined_class_id,
    className: String(row.joined_class_name),
    alreadyMember: row.outcome === "already_member",
  };
}

type ProfileResult = { ok: true } | { ok: false; message?: string; errors?: StudentProfileErrors };

export async function saveStudentProfileAction(input: unknown): Promise<ProfileResult> {
  const parsed = parseStudentProfile(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const context = await studentContext();
  if (!context) return STUDENT_NOT_ALLOWED;
  const { error } = await context.supabase.auth.updateUser({
    data: {
      first_name: parsed.profile.firstName,
      last_name: parsed.profile.lastName,
      gender: parsed.profile.gender,
    },
  });
  if (error) return { ok: false, message: "Could not save your profile. Please try again." };
  // Educators see the name on their roster; a class-less site just skips this.
  const { error: rosterError } = await context.supabase.rpc("refresh_my_roster_name");
  if (rosterError) console.warn("[profile] could not copy the name to rosters:", rosterError.code);
  revalidatePath("/", "layout");
  return { ok: true };
}
