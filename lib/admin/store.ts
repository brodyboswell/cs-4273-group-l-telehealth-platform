// Server-only privileged operations. Callers must check auth.getAdminUser first.
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminDatabase } from "@/lib/supabase/admin";
import type { Transcript } from "@/lib/chat/types";
import { isRecord, isTranscript, isValidSessionId } from "@/lib/chat/validation";

export interface AdminAccount {
  userId: string;
  email: string;
  approved: boolean;
  createdAt: string;
}
export interface AdminSession {
  sessionId: string;
  name: string;
  personaName: string;
  ownerId?: string;
  learnerEmail: string;
  createdAt: string;
  endedAt?: string;
  unavailable?: boolean;
}
export interface AccountFilters {
  offset: number;
  limit: number;
  search: string;
  status: "pending" | "approved" | "all";
}

export class UnsupportedSessionError extends Error {}

export function createAdminStore(client: SupabaseClient) {
  async function emails(ownerIds: string[]): Promise<Map<string, string>> {
    if (!ownerIds.length) return new Map();
    const { data, error } = await client.from("account_access").select("user_id,email").in("user_id", [...new Set(ownerIds)]);
    if (error) throw new Error("Could not load account details.");
    return new Map((data ?? []).map(row => [row.user_id, row.email]));
  }
  function transcriptFromRow(row: unknown): Transcript {
    if (!isRecord(row) || !isTranscript(row.data) || row.data.sessionId !== row.session_id || (row.data.ownerId ?? null) !== row.owner_id)
      throw new UnsupportedSessionError("This saved session has an unsupported or invalid format.");
    return row.data;
  }
  async function setAccountApproval(userId: string, approved: boolean): Promise<boolean> {
    const { data, error } = await client.from("account_access").update({ approved })
      .eq("user_id", userId).select("user_id").maybeSingle();
    if (error) throw new Error("Could not update account access.");
    return data !== null;
  }
  return {
    async listAccounts(filters: AccountFilters): Promise<AdminAccount[]> {
      let query = client.from("account_access").select("user_id,email,approved,created_at")
        .order("created_at", { ascending: false }).order("user_id", { ascending: false });
      if (filters.status !== "all") query = query.eq("approved", filters.status === "approved");
      if (filters.search) query = query.ilike("email", `%${filters.search.replace(/[%_\\]/g, "\\$&")}%`);
      const { data, error } = await query.range(filters.offset, filters.offset + filters.limit - 1);
      if (error) throw new Error("Could not load accounts.");
      return (data ?? []).map(row => ({ userId: row.user_id, email: row.email, approved: row.approved, createdAt: row.created_at }));
    },
    approveAccount: (userId: string) => setAccountApproval(userId, true),
    setAccountApproval,
    async listSessions(filters: { offset: number; limit: number; ownerId?: string }): Promise<AdminSession[]> {
      let query = client.from("practice_transcripts").select("session_id,data,owner_id,created_at")
        .order("updated_at", { ascending: false }).order("session_id", { ascending: false });
      if (filters.ownerId) query = query.eq("owner_id", filters.ownerId);
      const { data, error } = await query.range(filters.offset, filters.offset + filters.limit - 1);
      if (error) throw new Error("Could not load sessions.");
      // List from table metadata so one unsupported transcript cannot hide other sessions.
      // Full transcript validation remains mandatory when opening or downloading a record.
      const rows = data ?? [];
      const owners = await emails(rows.flatMap(row => typeof row.owner_id === "string" ? [row.owner_id] : []));
      return rows.map(row => {
        if (!isValidSessionId(row.session_id) || typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at)))
          throw new Error("Saved session metadata is unavailable.");
        let transcript: Transcript | null = null;
        try { transcript = transcriptFromRow(row); }
        catch (error) { if (!(error instanceof UnsupportedSessionError)) throw error; }
        const ownerId = typeof row.owner_id === "string" ? row.owner_id : undefined;
        return {
          sessionId: row.session_id,
          name: transcript ? transcript.name || `Practice with ${transcript.personaName}` : "Session needs review",
          personaName: transcript?.personaName ?? "Unavailable",
          ownerId, learnerEmail: ownerId ? owners.get(ownerId) || ownerId : "Legacy account",
          createdAt: transcript?.createdAt ?? row.created_at, endedAt: transcript?.endedAt,
          unavailable: transcript === null,
        };
      });
    },

    async readSession(sessionId: string): Promise<{ transcript: Transcript; learnerEmail: string } | null> {
      const { data, error } = await client.from("practice_transcripts").select("session_id,data,owner_id,created_at")
        .eq("session_id", sessionId).maybeSingle();
      if (error) throw new Error("Could not load this session.");
      if (!data) return null;
      const transcript = transcriptFromRow(data);
      const owners = await emails(transcript.ownerId ? [transcript.ownerId] : []);
      return { transcript, learnerEmail: transcript.ownerId ? owners.get(transcript.ownerId) || transcript.ownerId : "Legacy account" };
    },
  };
}

// Lazy creation keeps the server-only key out of build-time rendering and client bundles.
export const adminData = {
  listAccounts: (filters: AccountFilters) => createAdminStore(adminDatabase()).listAccounts(filters),
  approveAccount: (userId: string) => createAdminStore(adminDatabase()).approveAccount(userId),
  setAccountApproval: (userId: string, approved: boolean) => createAdminStore(adminDatabase()).setAccountApproval(userId, approved),
  listSessions: (filters: { offset: number; limit: number; ownerId?: string }) => createAdminStore(adminDatabase()).listSessions(filters),
  readSession: (sessionId: string) => createAdminStore(adminDatabase()).readSession(sessionId),
};
