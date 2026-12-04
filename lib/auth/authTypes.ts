// Stored in Supabase user_metadata, which account holders can edit themselves.
// That is acceptable only while both roles are open to self-service signup;
// move it to app_metadata or a profiles table before educators gain access to
// student data.
export type LoginRole = "educator" | "student";

export const LOGIN_DESTINATIONS: Record<LoginRole, string> = {
  educator: "/dashboard",
  student: "/courses",
};

function within(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`);
}

/**
 * Pages and APIs each role may open. Students fill in their profile at
 * /welcome, see their courses, run practice sessions, and read their own
 * session logs; everything else belongs to the educator workspace. APIs check
 * roles and ownership themselves.
 */
export function roleMayOpen(role: LoginRole, path: string): boolean {
  if (role === "educator") return !within(path, "/courses");
  return (
    path === "/welcome" ||
    within(path, "/courses") ||
    within(path, "/practice") ||
    (within(path, "/sessions") && path !== "/sessions/new") ||
    path.startsWith("/api/")
  );
}

export function parseLoginRole(value: unknown): LoginRole | null {
  return value === "educator" || value === "student" ? value : null;
}

export function storedRole(user: { user_metadata?: Record<string, unknown> } | null | undefined): LoginRole | null {
  return parseLoginRole(user?.user_metadata?.role);
}

// Accounts created before roles existed used the educator flow.
export function effectiveRole(user: { user_metadata?: Record<string, unknown> } | null | undefined): LoginRole {
  return storedRole(user) ?? "educator";
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export type LoginResult =
  | { ok: true; redirectTo: string }
  | { ok: false; message: string };

export type RegistrationResult = LoginResult;
