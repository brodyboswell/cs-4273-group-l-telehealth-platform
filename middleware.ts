import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./lib/supabase/config";
import { LOGIN_DESTINATIONS, effectiveRole } from "./lib/auth/authTypes";
import { VOICE_AGENT_ROUTES } from "./lib/voice/agentRoutes";

const PUBLIC_AUTH_PAGES = ["/login", "/signup", "/forgot-password"];
// Signed-in pages every role may open, in addition to its home page.
const SHARED_ACCOUNT_PAGES = ["/reset-password"];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  // The Python voice agent has no user session; these routes check the shared
  // VOICE_AGENT_SECRET themselves (lib/voice/agentAuth.ts).
  if (VOICE_AGENT_ROUTES.includes(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const isAuthPage = PUBLIC_AUTH_PAGES.includes(request.nextUrl.pathname);
  const noStore = (result: NextResponse) => {
    result.headers.set("Cache-Control", "private, no-store");
    return result;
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
    const denied = isApi
      ? NextResponse.json({ error: "Please log in to continue." }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url));
    response.cookies.getAll().forEach((cookie) => denied.cookies.set(cookie));
    return noStore(denied);
  }
  if (data.user && !isAuthPage) {
    const role = effectiveRole(data.user);
    const home = LOGIN_DESTINATIONS[role];
    const allowed = SHARED_ACCOUNT_PAGES.includes(request.nextUrl.pathname) || (role === "student"
      ? request.nextUrl.pathname === home
      : request.nextUrl.pathname !== LOGIN_DESTINATIONS.student);
    if (!allowed) {
      const redirected = isApi
        ? NextResponse.json({ error: "Your account doesn't have access to this." }, { status: 403 })
        : NextResponse.redirect(new URL(home, request.url));
      response.cookies.getAll().forEach((cookie) => redirected.cookies.set(cookie));
      return noStore(redirected);
    }
  }
  return noStore(response);
}

export const config = {
  matcher: [
    "/login",
    "/signup",
    "/forgot-password",
    "/reset-password",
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
