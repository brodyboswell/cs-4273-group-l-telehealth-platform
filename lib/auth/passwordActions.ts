"use server";

import { cookies } from "next/headers";
import { effectiveRole, LOGIN_DESTINATIONS } from "./authTypes";
import {
  parseNewPassword,
  parsePasswordChange,
  type NewPasswordErrors,
  type PasswordChangeErrors,
} from "./password";
import { RECOVERY_COOKIE, RECOVERY_COOKIE_MAX_AGE_SECONDS } from "./recovery";
import { parseResetCode, type ResetCodeErrors } from "./resetCode";
import { createClient } from "../supabase/server";

export async function changePasswordAction(
  input: unknown,
): Promise<{ ok: true } | { ok: false; message?: string; errors?: PasswordChangeErrors }> {
  const parsed = parsePasswordChange(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email) return { ok: false, message: "Please log in again to change your password." };

  // Re-check the current password so an unattended signed-in browser cannot change it.
  const { data: verified, error: verifyError } = await supabase.auth.signInWithPassword({
    email: data.user.email,
    password: parsed.change.currentPassword,
  });
  if (verifyError || verified.user?.id !== data.user.id) {
    if (verifyError?.code === "over_request_rate_limit")
      return { ok: false, message: "Too many attempts. Please wait a few minutes and try again." };
    return { ok: false, errors: { currentPassword: "That password is incorrect." } };
  }

  const { error: updateError } = await supabase.auth.updateUser({ password: parsed.change.newPassword });
  if (updateError) {
    if (updateError.code === "same_password")
      return { ok: false, errors: { newPassword: "Choose a password different from your current one." } };
    if (updateError.code === "weak_password")
      return { ok: false, errors: { newPassword: "Choose a stronger password." } };
    return { ok: false, message: "Could not change your password. Please try again." };
  }
  return { ok: true };
}

export async function verifyResetCodeAction(
  input: unknown,
): Promise<{ ok: true; redirectTo: string } | { ok: false; message?: string; errors?: ResetCodeErrors }> {
  const parsed = parseResetCode(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email: parsed.email,
    token: parsed.code,
    type: "recovery",
  });
  if (error || !data.user) {
    if (error?.code === "over_request_rate_limit" || error?.status === 429)
      return { ok: false, message: "Too many attempts. Please wait a few minutes and try again." };
    return {
      ok: false,
      errors: { code: "That code is incorrect or has expired. Check the newest email, or send a new code." },
    };
  }
  (await cookies()).set(RECOVERY_COOKIE, data.user.id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: RECOVERY_COOKIE_MAX_AGE_SECONDS,
  });
  return { ok: true, redirectTo: "/reset-password" };
}

export async function resetPasswordAction(
  input: unknown,
): Promise<{ ok: true; redirectTo: string } | { ok: false; message?: string; errors?: NewPasswordErrors }> {
  const parsed = parseNewPassword(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  const cookieStore = await cookies();
  if (error || !data.user || cookieStore.get(RECOVERY_COOKIE)?.value !== data.user.id)
    return { ok: false, message: "Your reset has expired. Request a new code to continue." };

  const { error: updateError } = await supabase.auth.updateUser({ password: parsed.newPassword });
  if (updateError) {
    if (updateError.code === "same_password")
      return { ok: false, errors: { newPassword: "Choose a password different from your current one." } };
    if (updateError.code === "weak_password")
      return { ok: false, errors: { newPassword: "Choose a stronger password." } };
    return { ok: false, message: "Could not reset your password. Please try again." };
  }
  cookieStore.delete(RECOVERY_COOKIE);
  return { ok: true, redirectTo: LOGIN_DESTINATIONS[effectiveRole(data.user)] };
}
