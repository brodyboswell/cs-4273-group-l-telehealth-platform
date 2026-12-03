import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";
import { isInvitationToken } from "@/lib/auth/invitations";

export async function POST(request: NextRequest) {
  let accepted = false;
  // Prevent another website from silently switching the user's signed-in account.
  if (request.headers.get("origin") === request.nextUrl.origin) {
    try {
      const form = await request.formData();
      const token = form.get("token_hash");
      if (isInvitationToken(token)) accepted = await auth.verifyInvitation(token);
    } catch {
      // Expired, reused, malformed, and unavailable invitations share a recoverable error.
    }
  }
  const response = NextResponse.redirect(new URL(
    accepted ? "/auth/set-password" : "/login?invitation=failed",
    request.nextUrl.origin,
  ), 303);
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
