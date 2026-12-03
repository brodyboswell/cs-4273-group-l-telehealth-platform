// Server/local administration only. Never import into a browser component.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isInvitationToken } from "./invitations";

export class InvitationSetupError extends Error {}

export function invitationOrigin(value: string): string {
  let url: URL;
  try { url = new URL(value); }
  catch { throw new InvitationSetupError("Use your full app address, such as https://your-app.vercel.app."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new InvitationSetupError("Use an HTTPS app origin without /login, query parameters, or credentials. HTTP is allowed only for localhost testing.");
  return url.origin;
}

export async function generateManualInvitation(
  client: SupabaseClient, email: string, siteUrl: string,
): Promise<string> {
  const recipient = email.trim();
  if (recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient))
    throw new InvitationSetupError("Enter one valid student email address.");
  const origin = invitationOrigin(siteUrl);
  // generateLink creates an invitation without invoking email delivery or SMTP.
  const { data, error } = await client.auth.admin.generateLink({ type: "invite", email: recipient });
  if (error)
    throw new InvitationSetupError("Could not generate an invitation. Check the Supabase project and secret key. An already registered user should log in normally; do not delete their account.");
  const hash = data.properties?.hashed_token;
  if (data.properties?.verification_type !== "invite" || !isInvitationToken(hash))
    throw new InvitationSetupError("Supabase did not return a valid invitation. No link was displayed.");
  // Use the app's existing acceptance route, not Supabase's fragment-token action_link.
  const link = new URL("/auth/invite", origin);
  link.searchParams.set("token_hash", hash);
  return link.toString();
}
