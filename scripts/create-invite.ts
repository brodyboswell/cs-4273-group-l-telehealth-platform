import { loadEnvConfig } from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { generateManualInvitation, InvitationSetupError } from "../lib/auth/manualInvites";

const usage = "Usage: npm run invite -- student@example.com --site-url https://your-app.vercel.app";

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && (args[0] === "--help" || args[0] === "-h")) {
    console.log(`${usage}\n\nReads NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY from .env.local.\nCreates one private invitation link; it does not send an email.\nThe app's invitation routes must already be deployed.`);
    return;
  }
  if (args.length !== 3 || args[1] !== "--site-url") throw new InvitationSetupError(usage);
  loadEnvConfig(process.cwd());
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret)
    throw new InvitationSetupError("Add NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to your git-ignored .env.local file. Never put the secret in a command or commit it.");
  let project: URL;
  try { project = new URL(url); }
  catch { throw new InvitationSetupError("NEXT_PUBLIC_SUPABASE_URL must be your Supabase project URL."); }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(project.hostname);
  if ((!local && (project.protocol !== "https:" || !project.hostname.endsWith(".supabase.co"))) ||
      (local && !["http:", "https:"].includes(project.protocol)) ||
      project.username || project.password || project.pathname !== "/" || project.search || project.hash)
    throw new InvitationSetupError("Use the HTTPS Supabase project URL, not the app URL. Local Supabase is also supported.");
  const client = createClient(project.origin, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const link = await generateManualInvitation(client, args[0], args[2]);
  console.log(`\nPrivate invitation link:\n${link}\n\nSend this only to the intended student using your normal email.\nIt grants account access and expires according to your Supabase Auth settings.\nNo email was sent by this command.`);
}

void main().catch(error => {
  // Do not print SDK responses, stack traces, or configuration values.
  const message = error instanceof InvitationSetupError
    ? error.message : "Could not reach the invitation service. Please try again.";
  console.error(message);
  process.exitCode = 1;
});
