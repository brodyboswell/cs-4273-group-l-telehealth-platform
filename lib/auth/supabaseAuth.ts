import { createClient } from "../supabase/client";
import type { LoginCredentials, LoginResult, RegistrationResult } from "./authTypes";

export async function signIn(credentials: LoginCredentials): Promise<LoginResult> {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);
  if (error) {
    return { ok: false, message: "Sign-in failed. Check your email and password and make sure your email is confirmed." };
  }
  return { ok: true, redirectTo: "/account/pending" };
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

/** Registration grants a login session, never approval to use practice features. */
export async function registerAccount(
  credentials: LoginCredentials, supabase = createClient(),
): Promise<RegistrationResult> {
  if (!credentials.email.trim() || credentials.password.length < 8 || credentials.password.length > 128)
    return { ok: false, message: "Enter your email and a password between 8 and 128 characters." };
  const { data, error } = await supabase.auth.signUp({
    email: credentials.email.trim(), password: credentials.password,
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
