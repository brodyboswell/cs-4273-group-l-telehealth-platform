"use server";

import { revalidatePath } from "next/cache";
import { effectiveRole } from "./authTypes";
import { parseEducatorProfile, type EducatorProfileErrors } from "./profile";
import { createClient } from "../supabase/server";

export async function saveEducatorProfileAction(
  input: unknown,
): Promise<{ ok: true } | { ok: false; message?: string; errors?: EducatorProfileErrors }> {
  const parsed = parseEducatorProfile(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user || effectiveRole(data.user) !== "educator")
    return { ok: false, message: "Please log in with an educator account to continue." };
  const { title, firstName, lastName, gender } = parsed.profile;
  const { error: updateError } = await supabase.auth.updateUser({
    data: { title, first_name: firstName, last_name: lastName, gender },
  });
  if (updateError) return { ok: false, message: "Could not save your profile. Please try again." };
  revalidatePath("/", "layout");
  return { ok: true };
}
