import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./lib/supabase/config";
import { isAdministrator } from "./lib/auth/adminAccess";
import { hasAccountApproval } from "./lib/auth/approval";
import { VOICE_AGENT_ROUTES } from "./lib/voice/agentRoutes";

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  // The Python voice agent has no user session; these routes check the shared
  // VOICE_AGENT_SECRET themselves (lib/voice/agentAuth.ts).
  if (VOICE_AGENT_ROUTES.includes(request.nextUrl.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const isAuthPage = ["/login", "/signup", "/auth/callback", "/auth/invite", "/auth/invite/accept"].includes(request.nextUrl.pathname);
  const noStore = (result: NextResponse) => {
    result.headers.set("Cache-Control", "private, no-store");
    if (request.nextUrl.pathname.startsWith("/auth/") || request.nextUrl.pathname.startsWith("/admin") || request.nextUrl.pathname.startsWith("/api/admin")) {
      result.headers.set("Referrer-Policy", "no-referrer");
      result.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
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
  const path = request.nextUrl.pathname;
  const isAdminPath = path === "/admin" || path.startsWith("/admin/") || path.startsWith("/api/admin/");
  if (data.user && isAdminPath && !isAdministrator(data.user)) {
    const denied = isApi
      ? NextResponse.json({ error: "Administrator access is required." }, { status: 403 })
      : new NextResponse("Administrator access is required.", { status: 403 });
    response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie));
    return noStore(denied);
  }
  if (data.user && !isAuthPage && !["/account/pending", "/auth/set-password"].includes(request.nextUrl.pathname)) {
    let approved = false;
    try { approved = await hasAccountApproval(supabase, data.user.id); }
    catch {
      const unavailable = isApi
        ? NextResponse.json({ error: "Account approval is unavailable. Please try again later." }, { status: 503 })
        : new NextResponse("Account approval is unavailable. Please try again later.", { status: 503 });
      response.cookies.getAll().forEach(cookie => unavailable.cookies.set(cookie));
      return noStore(unavailable);
    }
    if (!approved) {
      const pending = isApi
        ? NextResponse.json({ error: "Your account is awaiting instructor approval." }, { status: 403 })
        : NextResponse.redirect(new URL("/account/pending", request.url));
      response.cookies.getAll().forEach(cookie => pending.cookies.set(cookie));
      return noStore(pending);
    }
  }
  return noStore(response);
}

export const config = {
  matcher: ["/login", "/signup", "/auth/:path*", "/account/:path*", "/admin/:path*", "/practice/:path*", "/sessions/:path*", "/api/:path*"],
};
