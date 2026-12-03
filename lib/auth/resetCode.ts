/** Shared browser/server rules for the emailed password-reset code. */

// Supabase's "Email OTP Length" setting allows 6 to 10 digits.
const RESET_CODE_PATTERN = /^\d{6,10}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ResetCodeErrors = Partial<Record<"email" | "code", string>>;

export function resetEmailError(email: string): string | undefined {
  return EMAIL_PATTERN.test(email) && email.length <= 254 ? undefined : "Enter a valid email address.";
}

export function parseResetCode(
  input: unknown,
): { ok: true; email: string; code: string } | { ok: false; errors: ResetCodeErrors } {
  const record = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const email = typeof record.email === "string" ? record.email.trim() : "";
  // People often paste codes with spaces or dashes.
  const code = typeof record.code === "string" ? record.code.replace(/[\s-]/g, "") : "";
  const errors: ResetCodeErrors = {};
  const emailError = resetEmailError(email);
  if (emailError) errors.email = emailError;
  if (!code) errors.code = "Enter the code from your email.";
  else if (!RESET_CODE_PATTERN.test(code)) errors.code = "The code is 6 to 10 digits.";
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, email, code };
}
