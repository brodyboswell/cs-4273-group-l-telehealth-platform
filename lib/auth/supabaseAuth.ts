import { createClient } from "../supabase/client";
import {
  LOGIN_DESTINATIONS,
  effectiveRole,
  storedRole,
  type LoginCredentials,
  type LoginResult,
  type LoginRole,
  type RegistrationResult,
} from "./authTypes";

export async function signIn(
  credentials: LoginCredentials,
  role: LoginRole = "educator",
  supabase = createClient(),
): Promise<LoginResult> {
  const { data, error } = await supabase.auth.signInWithPassword(credentials);
  if (error) {
    return { ok: false, message: "Sign-in failed. Check your email and password and make sure your email is confirmed." };
  }
  const accountRole = effectiveRole(data.user);
  if (accountRole !== role) {
    await supabase.auth.signOut();
    return {
      ok: false,
      message: `This account is registered as ${accountRole === "educator" ? "an educator" : "a student"}. Use the ${accountRole} log in instead.`,
    };
  }
  if (!storedRole(data.user)) {
    // Best effort: effectiveRole already treats role-less accounts as educators.
    await supabase.auth.updateUser({ data: { role: accountRole } });
  }
  // Middleware sends accounts that are not approved yet to /account/pending.
  return { ok: true, redirectTo: LOGIN_DESTINATIONS[role] };
}

// Must run in the browser: the PKCE verifier saved here lets /auth/callback
// recognize the emailed link as a password reset.
export async function requestPasswordReset(
  email: string,
  origin: string,
  supabase = createClient(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  // Supabase reports success for unknown emails, so this never reveals which accounts exist.
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL("/auth/callback", origin).toString(),
  });
  if (!error) return { ok: true };
  if (error.code === "over_email_send_rate_limit" || error.status === 429) {
    // Supabase allows one email per address per minute and only a few per hour on its built-in sender.
    const seconds = /after (\d+) seconds?/i.exec(error.message)?.[1];
    return {
      ok: false,
      message: seconds
        ? `Please wait ${seconds} seconds before requesting another code.`
        : "The email service has reached its hourly sending limit. Please try again later.",
    };
  }
  if (error.code === "validation_failed" || error.code === "email_address_invalid")
    return { ok: false, message: "Enter a valid email address." };
  return { ok: false, message: "We couldn't send a reset link. Please try again." };
}

export async function signOut(): Promise<{ redirectTo: string }> {
  const { error } = await createClient().auth.signOut();
  if (error) throw error;
  return { redirectTo: "/login" };
}

/** Updates only the authenticated user's password; it never creates an account. */
export async function setInvitedPassword(password: string, supabase = createClient()): Promise<LoginResult> {
  if (password.length < 8 || password.length > 128)
    return { ok: false, message: "Use a password between 8 and 128 characters." };
  const { data, error: userError } = await supabase.auth.getUser();
  if (userError || !data.user)
    return { ok: false, message: "Your session has expired. Contact your instructor if you cannot log in." };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (error.code === "weak_password")
      return { ok: false, message: "Choose a stronger password with at least 8 characters." };
    return { ok: false, message: "Could not save your password. Please try again." };
  }
  return { ok: true, redirectTo: "/account/pending" };
}

/**
 * Registration grants a login session, never approval to use practice features.
 * The role only chooses which pages the account sees once an instructor approves it.
 */
export async function registerAccount(
  credentials: LoginCredentials,
  supabase = createClient(),
  role: LoginRole = "educator",
): Promise<RegistrationResult> {
  if (!credentials.email.trim() || credentials.password.length < 8 || credentials.password.length > 128)
    return { ok: false, message: "Enter your email and a password between 8 and 128 characters." };
  const { data, error } = await supabase.auth.signUp({
    email: credentials.email.trim(),
    password: credentials.password,
    options: { data: { role } },
  });
  if (error) {
    if (error.code === "weak_password")
      return { ok: false, message: "Choose a stronger password with at least 8 characters." };
    if (error.status === 429)
      return { ok: false, message: "Too many attempts. Please wait a few minutes and try again." };
    return { ok: false, message: "Could not create your account. Try logging in if you already registered, or contact your instructor." };
  }
  if (!data.session)
    return { ok: false, message: "Registration requires an email confirmation. Contact your instructor for help before trying again." };
  return { ok: true, redirectTo: "/account/pending" };
}
