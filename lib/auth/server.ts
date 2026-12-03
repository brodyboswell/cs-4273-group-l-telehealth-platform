import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "../supabase/server";
import { hasAccountApproval } from "./approval";
import { isAdministrator } from "./adminAccess";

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
  async exchangeCodeForSession(code: string): Promise<boolean> {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return !error;
  },
  async getAuthenticatedUser(): Promise<{ id: string; email?: string } | null> {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getUser();
    return error ? null : data.user;
  },
  async isApproved(userId: string): Promise<boolean> {
    return hasAccountApproval(await createClient(), userId);
  },
  async getUser(client?: SupabaseClient): Promise<{ id: string } | null> {
    const supabase = client ?? await createClient();
    // Identity and approval are both verified server-side, independently of middleware.
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) return null;
    return await hasAccountApproval(supabase, data.user.id) ? data.user : null;
  },
};
