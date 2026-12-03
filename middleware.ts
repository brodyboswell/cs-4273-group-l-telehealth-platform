import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./lib/supabase/config";
import { isAdministrator } from "./lib/auth/adminAccess";
import { hasAccountApproval } from "./lib/auth/approval";
import { LOGIN_DESTINATIONS, effectiveRole } from "./lib/auth/authTypes";
import { VOICE_AGENT_ROUTES } from "./lib/voice/agentRoutes";

const PUBLIC_AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/auth/callback", "/auth/invite", "/auth/invite/accept"];
// Signed-in pages that work before approval, so new users can wait and anyone can recover a password.
const PRE_APPROVAL_PAGES = ["/account/pending", "/auth/set-password", "/reset-password"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  // The Python voice agent has no user session; these routes check the shared
  // VOICE_AGENT_SECRET themselves (lib/voice/agentAuth.ts).
  if (VOICE_AGENT_ROUTES.includes(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const path = request.nextUrl.pathname;
  const isApi = path.startsWith("/api/");
  const isAuthPage = PUBLIC_AUTH_PAGES.includes(path);
  const noStore = (result: NextResponse) => {
    result.headers.set("Cache-Control", "private, no-store");
    if (path.startsWith("/auth/") || path.startsWith("/admin") || path.startsWith("/api/admin")) {
      result.headers.set("Referrer-Policy", "no-referrer");
      result.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return result;
  };
  const withSessionCookies = (result: NextResponse) => {
    response.cookies.getAll().forEach((cookie) => result.cookies.set(cookie));
    return noStore(result);
  };

  // Keep the login screen usable while a developer supplies project settings.
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    if (isAuthPage) return noStore(response);
    return noStore(isApi
      ? NextResponse.json({ error: "Authentication is not configured." }, { status: 503 })
      : NextResponse.redirect(new URL("/login", request.url)));
  }

  const { url, key } = getSupabaseConfig();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if ((error || !data.user) && !isAuthPage) {
    return withSessionCookies(isApi
      ? NextResponse.json({ error: "Please log in to continue." }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url)));
  }
  if (!data.user || isAuthPage) return noStore(response);

  const isAdminPath = path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin/");
  if (isAdminPath && !isAdministrator(data.user)) {
    return withSessionCookies(isApi
      ? NextResponse.json({ error: "Administrator access is required." }, { status: 403 })
      : new NextResponse("Administrator access is required.", { status: 403 }));
  }
  if (PRE_APPROVAL_PAGES.includes(path)) return noStore(response);

  let approved = false;
  try { approved = await hasAccountApproval(supabase, data.user.id); }
  catch {
    return withSessionCookies(isApi
      ? NextResponse.json({ error: "Account approval is unavailable. Please try again later." }, { status: 503 })
      : new NextResponse("Account approval is unavailable. Please try again later.", { status: 503 }));
  }
  if (!approved) {
    return withSessionCookies(isApi
      ? NextResponse.json({ error: "Your account is awaiting instructor approval." }, { status: 403 })
      : NextResponse.redirect(new URL("/account/pending", request.url)));
  }

  const role = effectiveRole(data.user);
  const home = LOGIN_DESTINATIONS[role];
  const allowed = role === "student" ? path === home : path !== LOGIN_DESTINATIONS.student;
  if (!allowed) {
    return withSessionCookies(isApi
      ? NextResponse.json({ error: "Your account doesn't have access to this." }, { status: 403 })
      : NextResponse.redirect(new URL(home, request.url)));
  }
  return noStore(response);
}

export const config = {
  matcher: [
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
    "/auth/:path*",
    "/account/:path*",
    "/admin/:path*",
    "/class-code",
    "/welcome",
    "/dashboard",
    "/settings",
    "/clients/:path*",
    "/students/:path*",
    "/assignments/:path*",
    "/grades/:path*",
    "/practice/:path*",
    "/sessions/:path*",
    "/api/:path*",
  ],
};
