import { NextResponse, type NextRequest } from "next/server";
import { auth, type ExchangedSession } from "@/lib/auth/server";
import { RECOVERY_COOKIE, RECOVERY_COOKIE_MAX_AGE_SECONDS } from "@/lib/auth/recovery";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  // Supabase redirects here with error_code instead of a code when the link was already used or expired.
  const linkError = params.get("error_code") ?? params.get("error");
  let session: ExchangedSession | null = null;
  if (code) {
    try {
      session = await auth.exchangeCodeForSession(code);
    } catch {
      // Expired links or missing verifier cookies must not grant access.
    }
  }
  if (!session) {
    // Names and codes only; never log the code, tokens, or cookie values.
    console.warn("[auth/callback] email link sign-in failed", {
      hadCode: Boolean(code),
      linkError,
      hasVerifierCookie: request.cookies.getAll().some(({ name }) => name.includes("code-verifier")),
      host: request.nextUrl.host,
    });
  }
  const destination = !session
    ? `/login?confirmation=${linkError === "otp_expired" ? "expired" : "failed"}`
    : session.recovery
      ? "/reset-password"
      // The pending page forwards approved accounts to their role's home.
      : "/account/pending";
  const response = NextResponse.redirect(new URL(destination, request.nextUrl.origin));
  if (session?.recovery) {
    response.cookies.set(RECOVERY_COOKIE, session.userId, {
      httpOnly: true,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      path: "/",
      maxAge: RECOVERY_COOKIE_MAX_AGE_SECONDS,
    });
  }
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
