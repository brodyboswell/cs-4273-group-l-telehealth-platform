import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "../supabase/server";
import { hasAccountApproval } from "./approval";
import { isAdministrator } from "./adminAccess";
import { effectiveRole, type LoginRole } from "./authTypes";

type ServerUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };

export interface ExchangedSession {
  role: LoginRole;
  userId: string;
  /** True when the link came from a password-reset request made in this browser. */
  recovery: boolean;
}

export const auth = {
  async getAdminUser(client?: SupabaseClient): Promise<{ id: string; email?: string } | null> {
    const supabase = client ?? await createClient();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || !isAdministrator(data.user)) return null;
    return await hasAccountApproval(supabase, data.user.id) ? data.user : null;
  },
  async verifyInvitation(tokenHash: string, client?: SupabaseClient): Promise<boolean> {
    const supabase = client ?? await createClient();
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
    return !error && Boolean(data.session && data.user);
  },
  /** Returns the signed-in account, or null when the code is invalid. */
  async exchangeCodeForSession(code: string): Promise<ExchangedSession | null> {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error || !data.user) {
      console.warn("[auth/callback] code exchange rejected", { code: error?.code, status: error?.status, message: error?.message });
      return null;
    }
    // auth-js 2.x returns redirectType at runtime but omits it from its types.
    const redirectType = (data as { redirectType?: unknown }).redirectType;
    return { role: effectiveRole(data.user), userId: data.user.id, recovery: redirectType === "recovery" };
  },
  /** Signed in, whether or not the account is approved yet. */
  async getAuthenticatedUser(): Promise<ServerUser | null> {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    return error ? null : data.user;
  },
  async isApproved(userId: string): Promise<boolean> {
    return hasAccountApproval(await createClient(), userId);
  },
  async getUser(client?: SupabaseClient): Promise<ServerUser | null> {
    const supabase = client ?? await createClient();
    // Identity and approval are both verified server-side, independently of middleware.
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return await hasAccountApproval(supabase, data.user.id) ? data.user : null;
  },
};
