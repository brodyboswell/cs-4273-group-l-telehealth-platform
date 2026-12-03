import { createClient } from "../supabase/client";
import {
  LOGIN_DESTINATIONS,
  effectiveRole,
  storedRole,
  type LoginCredentials,
  type LoginResult,
  type LoginRole,
  type SignupResult,
} from "./authTypes";

export async function signUp(
  credentials: LoginCredentials,
  origin: string,
  supabase = createClient(),
  role: LoginRole = "educator",
): Promise<SignupResult> {
  const { data, error } = await supabase.auth.signUp({
    ...credentials,
    options: {
      emailRedirectTo: new URL("/auth/callback", origin).toString(),
      data: { role },
    },
  });
  if (error) {
    if (error.code === "weak_password")
      return { ok: false, message: "Choose a stronger password with at least 8 characters." };
    if (error.code === "over_email_send_rate_limit" || error.status === 429)
      return { ok: false, message: "Too many signup attempts. Please wait a few minutes and try again." };
    if (error.code === "signup_disabled")
      return { ok: false, message: "Account creation is currently disabled. Please contact your instructor." };
    return { ok: false, message: "Could not create an account. Check your details, or log in if you already have an account." };
  }
  // With confirmation enabled, signup creates a user but grants no session.
  return data.session
    ? { ok: true, redirectTo: LOGIN_DESTINATIONS[storedRole(data.user) ?? role] }
    : { ok: true, confirmationRequired: true };
}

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
