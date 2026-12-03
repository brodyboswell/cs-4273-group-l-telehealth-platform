import type { SupabaseClient } from "@supabase/supabase-js";

/** Read with the verified user's client; RLS exposes only their approval row. */
export async function hasAccountApproval(client: SupabaseClient, userId: string): Promise<boolean> {
  const { data, error } = await client.from("account_access")
    .select("approved").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Account approval is unavailable. Please try again later.");
  return data?.approved === true;
}
