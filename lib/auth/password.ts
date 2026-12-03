/** Shared browser/server rules for choosing a new password. */

export const MIN_PASSWORD_LENGTH = 8;
// Supabase hashes passwords with bcrypt, which ignores bytes past 72.
export const MAX_PASSWORD_LENGTH = 72;

export interface PasswordChange {
  currentPassword: string;
  newPassword: string;
}

export type PasswordChangeErrors = Partial<Record<"currentPassword" | "newPassword" | "confirmPassword", string>>;
export type NewPasswordErrors = Pick<PasswordChangeErrors, "newPassword" | "confirmPassword">;

const text = (value: unknown) => (typeof value === "string" ? value : "");
const asRecord = (input: unknown) =>
  typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};

function newPasswordErrors(newPassword: string, confirmPassword: string): NewPasswordErrors {
  if (newPassword.length < MIN_PASSWORD_LENGTH)
    return { newPassword: `Use at least ${MIN_PASSWORD_LENGTH} characters.` };
  if (new TextEncoder().encode(newPassword).length > MAX_PASSWORD_LENGTH)
    return { newPassword: `Use ${MAX_PASSWORD_LENGTH} characters or fewer.` };
  if (confirmPassword !== newPassword) return { confirmPassword: "Your passwords do not match." };
  return {};
}

/** A new password and its confirmation, used when resetting from an email link. */
export function parseNewPassword(
  input: unknown,
): { ok: true; newPassword: string } | { ok: false; errors: NewPasswordErrors } {
  const record = asRecord(input);
  const newPassword = text(record.newPassword);
  const errors = newPasswordErrors(newPassword, text(record.confirmPassword));
  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, newPassword };
}

export function parsePasswordChange(
  input: unknown,
): { ok: true; change: PasswordChange } | { ok: false; errors: PasswordChangeErrors } {
  const record = asRecord(input);
  const currentPassword = text(record.currentPassword);
  const newPassword = text(record.newPassword);
  const errors: PasswordChangeErrors = newPasswordErrors(newPassword, text(record.confirmPassword));
  if (!currentPassword) errors.currentPassword = "Enter your current password.";
  else if (!errors.newPassword && newPassword === currentPassword) {
    delete errors.confirmPassword;
    errors.newPassword = "Choose a password different from your current one.";
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, change: { currentPassword, newPassword } };
}
