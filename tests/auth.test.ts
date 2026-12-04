import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { GET as confirmSignup } from "../app/auth/callback/route";
import { auth } from "../lib/auth/server";
import { RECOVERY_COOKIE, RECOVERY_COOKIE_MAX_AGE_SECONDS } from "../lib/auth/recovery";
import { registerAccount, requestPasswordReset, setInvitedPassword, signIn } from "../lib/auth/supabaseAuth";
import { createBrowserClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { POST as acceptInvitation } from "../app/auth/invite/accept/route";
import SetPasswordPage from "../app/auth/set-password/page";
import InvitationPage from "../app/auth/invite/page";
import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";

const originalUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const originalKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

afterEach(() => {
  if (originalUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = originalUrl;
  if (originalKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = originalKey;
});

describe("authentication middleware", () => {
  it("blocks protected pages and APIs when Supabase is unconfigured", async () => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    const page = await middleware(new NextRequest("http://localhost/practice/whiteboard"));
    assert.equal(page.status, 307);
    assert.equal(page.headers.get("location"), "http://localhost/login");
    const api = await middleware(new NextRequest("http://localhost/api/chat"));
    assert.equal(api.status, 503);
    assert.match(api.headers.get("cache-control") ?? "", /no-store/);
    const login = await middleware(new NextRequest("http://localhost/login"));
    assert.equal(login.status, 200);
    const signup = await middleware(new NextRequest("http://localhost/signup"));
    assert.equal(signup.status, 200);
  });

  it("rejects missing sessions without making a network request", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    context.mock.method(globalThis, "fetch", () => {
      throw new Error("Unexpected network request");
    });
    const api = await middleware(new NextRequest("http://localhost/api/transcripts"));
    assert.equal(api.status, 401);
    const page = await middleware(new NextRequest("http://localhost/practice"));
    assert.equal(page.headers.get("location"), "http://localhost/login");
    const courses = await middleware(new NextRequest("http://localhost/courses"));
    assert.equal(courses.headers.get("location"), "http://localhost/login");
    const login = await middleware(new NextRequest("http://localhost/login"));
    assert.equal(login.status, 200);
    assert.match(login.headers.get("cache-control") ?? "", /no-store/);
    const signup = await middleware(new NextRequest("http://localhost/signup"));
    assert.equal(signup.status, 200);
  });

  function signedInRequest(path: string, metadata: Record<string, unknown>) {
    const user = { id: "role-user", aud: "authenticated", user_metadata: metadata };
    const session = {
      access_token: "test-access-token",
      refresh_token: "test-refresh-token",
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user,
    };
    const value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
    return {
      user,
      request: new NextRequest(`http://localhost${path}`, { headers: { cookie: `sb-test-auth-token=${value}` } }),
    };
  }

  function mockUserLookup(
    context: { mock: { method: typeof import("node:test").mock.method } },
    user: object,
    approved = true,
  ) {
    context.mock.method(globalThis, "fetch", async (input: string) => {
      const path = new URL(input).pathname;
      if (path === "/rest/v1/account_access") return Response.json({ approved });
      assert.equal(path, "/auth/v1/user");
      return Response.json(user);
    });
  }

  it("sends unapproved accounts of either role to the pending page, but allows password recovery", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    for (const metadata of [{ role: "student" }, { role: "educator" }]) {
      mockUserLookup(context, signedInRequest("/", metadata).user, false);
      for (const path of ["/courses", "/dashboard"]) {
        const page = await middleware(signedInRequest(path, metadata).request);
        assert.equal(page.headers.get("location"), "http://localhost/account/pending", path);
      }
      for (const path of ["/account/pending", "/reset-password"]) {
        const page = await middleware(signedInRequest(path, metadata).request);
        assert.equal(page.status, 200, path);
      }
      context.mock.restoreAll();
    }
  });

  it("keeps students on their courses, practice sessions, and session logs", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const metadata = { role: "student" };
    mockUserLookup(context, signedInRequest("/", metadata).user);
    for (const path of ["/sessions/new", "/dashboard", "/clients", "/classes", "/students", "/assignments", "/grades", "/settings", "/class-code"]) {
      const educatorPage = await middleware(signedInRequest(path, metadata).request);
      assert.equal(educatorPage.headers.get("location"), "http://localhost/courses", path);
    }
    for (const path of ["/courses", "/courses/7d1f8c1e-2a5b-4c3d-9e8f-0a1b2c3d4e5f", "/practice/s-abc12345", "/sessions", "/sessions/s-abc12345", "/api/chat", "/reset-password"]) {
      const page = await middleware(signedInRequest(path, metadata).request);
      assert.equal(page.status, 200, path);
    }
  });

  it("keeps the forgot-password page public", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const forgot = await middleware(new NextRequest("http://localhost/forgot-password"));
    assert.equal(forgot.status, 200);
  });

  it("sends educators and legacy accounts away from student courses", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    for (const metadata of [{ role: "educator" }, {}]) {
      mockUserLookup(context, signedInRequest("/", metadata).user);
      for (const path of ["/courses", "/courses/7d1f8c1e-2a5b-4c3d-9e8f-0a1b2c3d4e5f"]) {
        const courses = await middleware(signedInRequest(path, metadata).request);
        assert.equal(courses.headers.get("location"), "http://localhost/dashboard", path);
      }
      for (const path of ["/dashboard", "/classes", "/sessions/new"]) {
        const page = await middleware(signedInRequest(path, metadata).request);
        assert.equal(page.status, 200, path);
      }
      context.mock.restoreAll();
    }
  });
});

describe("role-based sign-in", () => {
  function testClient() {
    const jar = new Map<string, string>();
    return createBrowserClient("https://test.supabase.co", "test-publishable-key", {
      isSingleton: false,
      cookies: {
        getAll: () => [...jar].map(([name, value]) => ({ name, value })),
        setAll: (cookies) => cookies.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
      },
    });
  }
  const credentials = { email: "learner@example.com", password: "test-password-only" };

  function mockAuthServer(
    context: { mock: { method: typeof import("node:test").mock.method } },
    metadata: Record<string, unknown>,
  ) {
    const calls: { path: string; body: unknown }[] = [];
    const user = { id: "role-user", aud: "authenticated", email: credentials.email, user_metadata: metadata };
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit = {}) => {
      const path = new URL(input).pathname;
      calls.push({ path, body: init.body ? JSON.parse(String(init.body)) : null });
      // With email confirmation off, signup returns a session just like password sign-in.
      if (path === "/auth/v1/token" || path === "/auth/v1/signup")
        return Response.json({
          access_token: "test-access-token",
          refresh_token: "test-refresh-token",
          token_type: "bearer",
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user,
        });
      if (path === "/auth/v1/user") return Response.json(user);
      return new Response(null, { status: 204 });
    });
    return calls;
  }

  it("sends each role to its own landing page", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    mockAuthServer(context, { role: "student" });
    assert.deepEqual(await signIn(credentials, "student", testClient()), { ok: true, redirectTo: "/courses" });
  });

  it("rejects the other role's log in and signs the account back out", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const calls = mockAuthServer(context, { role: "educator" });
    const result = await signIn(credentials, "student", testClient());
    assert.equal(result.ok, false);
    assert.match("message" in result ? result.message : "", /registered as an educator/);
    assert.ok(calls.some((call) => call.path === "/auth/v1/logout"));
  });

  it("treats accounts created before roles existed as educators", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    let calls = mockAuthServer(context, {});
    const asStudent = await signIn(credentials, "student", testClient());
    assert.match("message" in asStudent ? asStudent.message : "", /registered as an educator/);
    assert.ok(!calls.some((call) => call.path === "/auth/v1/user" && call.body));

    context.mock.restoreAll();
    calls = mockAuthServer(context, {});
    assert.deepEqual(await signIn(credentials, "educator", testClient()), { ok: true, redirectTo: "/dashboard" });
    const update = calls.find((call) => call.path === "/auth/v1/user" && call.body);
    assert.deepEqual((update?.body as { data?: unknown })?.data, { role: "educator" });
  });

  it("registers the chosen role and sends the new account to the approval check", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const calls = mockAuthServer(context, { role: "student" });
    assert.deepEqual(await registerAccount(credentials, testClient(), "student"), { ok: true, redirectTo: "/account/pending" });
    const signup = calls.find((call) => call.path === "/auth/v1/signup");
    assert.deepEqual((signup?.body as { data?: unknown })?.data, { role: "student" });
  });

  it("requests a password-reset email that returns to the PKCE callback", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    let status = 200;
    let msg = "email rate limit exceeded";
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      const url = new URL(input);
      assert.equal(url.pathname, "/auth/v1/recover");
      assert.equal(url.searchParams.get("redirect_to"), "http://localhost:3000/auth/callback");
      const body = JSON.parse(String(init.body));
      assert.equal(body.email, "learner@example.com");
      assert.equal(typeof body.code_challenge, "string");
      return status === 200
        ? Response.json({})
        : Response.json({ code: "over_email_send_rate_limit", msg }, {
          status,
          headers: { "x-supabase-api-version": "2024-01-01" },
        });
    });
    assert.deepEqual(await requestPasswordReset("learner@example.com", "http://localhost:3000", testClient()), { ok: true });
    status = 429;
    const hourly = await requestPasswordReset("learner@example.com", "http://localhost:3000", testClient());
    assert.match("message" in hourly ? hourly.message : "", /hourly sending limit/);
    msg = "For security purposes, you can only request this after 42 seconds.";
    const perMinute = await requestPasswordReset("learner@example.com", "http://localhost:3000", testClient());
    assert.match("message" in perMinute ? perMinute.message : "", /wait 42 seconds/);
  });
});

describe("legacy individual invitation access", () => {
  const tokenHash = "test-invitation-hash";
  function inviteRequest(body = tokenHash, origin = "http://localhost") {
    return new NextRequest("http://localhost/auth/invite/accept?next=https://example.org", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin },
      body: new URLSearchParams({ token_hash: body }),
    });
  }

  it("requires a session before setting a password", async context => {
    context.mock.method(auth, "getAuthenticatedUser", async () => null);
    await assert.rejects(SetPasswordPage(), /NEXT_REDIRECT/);
  });

  it("allows invite landing/acceptance but protects password setup without a session", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    for (const pathname of ["/auth/invite", "/auth/invite/accept", "/auth/callback"]) {
      const response = await middleware(new NextRequest(`http://localhost${pathname}`));
      assert.equal(response.status, 200);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    }
    const protectedPage = await middleware(new NextRequest("http://localhost/auth/set-password"));
    assert.equal(protectedPage.headers.get("location"), "http://localhost/login");
  });

  it("renders an acceptance form without consuming the token on GET", async context => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const verify = context.mock.method(auth, "verifyInvitation", async () => true);
    // Next supplies the JSX runtime; direct Node rendering uses the classic transform.
    const previousReact = (globalThis as { React?: typeof React }).React;
    Object.assign(globalThis, { React });
    try {
      const html = renderToStaticMarkup(await InvitationPage({ searchParams: Promise.resolve({ token_hash: tokenHash }) }));
      assert.match(html, /method="post"/);
      assert.match(html, /action="\/auth\/invite\/accept"/);
      assert.match(html, /Accept invitation/);
      assert.equal(verify.mock.callCount(), 0);
      const invalid = renderToStaticMarkup(await InvitationPage({ searchParams: Promise.resolve({}) }));
      assert.doesNotMatch(invalid, /<form/);
    } finally {
      if (previousReact) Object.assign(globalThis, { React: previousReact });
      else delete (globalThis as { React?: typeof React }).React;
    }
  });

  it("verifies invitations only on an explicit same-origin POST and uses a fixed redirect", async context => {
    const verify = context.mock.method(auth, "verifyInvitation", async (hash: string) => {
      assert.equal(hash, tokenHash);
      return true;
    });
    const response = await acceptInvitation(inviteRequest());
    assert.equal(verify.mock.callCount(), 1);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), "http://localhost/auth/set-password");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
  });

  it("rejects cross-origin, missing, and oversized tokens before contacting Supabase", async context => {
    const verify = context.mock.method(auth, "verifyInvitation", async () => true);
    for (const request of [inviteRequest(tokenHash, "https://example.org"), inviteRequest(""), inviteRequest("x".repeat(1025))]) {
      const response = await acceptInvitation(request);
      assert.equal(response.headers.get("location"), "http://localhost/login?invitation=failed");
    }
    assert.equal(verify.mock.callCount(), 0);
  });

  it("handles expired/reused invites and service failures without exposing tokens or raw errors", async context => {
    const verify = context.mock.method(auth, "verifyInvitation", async () => false);
    const expired = await acceptInvitation(inviteRequest());
    verify.mock.mockImplementation(async () => { throw new Error("Internal details"); });
    const failed = await acceptInvitation(inviteRequest());
    for (const response of [expired, failed]) {
      assert.equal(response.headers.get("location"), "http://localhost/login?invitation=failed");
      assert.doesNotMatch(await response.text(), /Internal details|test-invitation-hash/);
    }
  });

  it("uses Supabase's invite verification type, never public signup", async context => {
    const client = createClient("https://test.supabase.co", "test-key", { auth: { persistSession: false, autoRefreshToken: false } });
    let succeeds = false;
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      assert.equal(new URL(input).pathname, "/auth/v1/verify");
      const body = JSON.parse(String(init.body));
      assert.equal(body.token_hash, tokenHash);
      assert.equal(body.type, "invite");
      assert.equal(body.password, undefined);
      if (succeeds) return Response.json({
        access_token: [Buffer.from("{}").toString("base64url"), Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), Buffer.from("signature").toString("base64url")].join("."),
        refresh_token: "test-refresh-token", expires_in: 3600, token_type: "bearer",
        user: { id: "invited-user", email: "learner@example.com" },
      });
      return Response.json({ code: "otp_expired", msg: "Expired" }, { status: 403 });
    });
    assert.equal(await auth.verifyInvitation(tokenHash, client), false);
    succeeds = true;
    assert.equal(await auth.verifyInvitation(tokenHash, client), true);
  });
});

describe("invited password setup", () => {
  function client() {
    return createClient("https://test.supabase.co", "test-key", { auth: { persistSession: false, autoRefreshToken: false } });
  }
  const user = { id: "invited-user", email: "learner@example.com", app_metadata: {}, user_metadata: {}, aud: "authenticated", created_at: "2026-12-03T00:00:00Z" };
  const accessToken = [Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url"), Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), Buffer.from("test-signature").toString("base64url")].join(".");

  it("rejects invalid password lengths and unauthenticated updates", async context => {
    const fetch = context.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected request"); });
    const supabase = client();
    assert.equal((await setInvitedPassword("short", supabase)).ok, false);
    assert.equal((await setInvitedPassword("x".repeat(129), supabase)).ok, false);
    assert.equal((await setInvitedPassword("test-password-only", supabase)).ok, false);
    assert.equal(fetch.mock.callCount(), 0);
  });

  it("updates only the signed-in user's password and reports recoverable provider errors", async context => {
    let fail = false;
    let updates = 0;
    context.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      assert.equal(url.pathname, "/auth/v1/user");
      if (init?.method === "PUT") {
        updates++;
        assert.equal(JSON.parse(String(init.body)).password, "test-password-only");
        if (fail) return Response.json({ code: "weak_password", msg: "Internal details" }, { status: 422, headers: { "x-supabase-api-version": "2024-01-01" } });
      }
      return Response.json(user);
    });
    const supabase = client();
    assert.equal((await supabase.auth.setSession({ access_token: accessToken, refresh_token: "test-refresh-token" })).error, null);
    assert.deepEqual(await setInvitedPassword("test-password-only", supabase), { ok: true, redirectTo: "/account/pending" });
    fail = true;
    const result = await setInvitedPassword("test-password-only", supabase);
    assert.equal(result.ok, false);
    assert.match("message" in result ? result.message : "", /stronger/);
    assert.equal(updates, 2);
  });
});

describe("legacy code confirmation callback", () => {
  it("exchanges a valid code and redirects only to the approval check", async (context) => {
    const exchange = context.mock.method(auth, "exchangeCodeForSession", async (code: string) => {
      assert.equal(code, "valid-test-code");
      return { role: "educator" as const, userId: "confirmed-user", recovery: false };
    });
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=valid-test-code&next=https://example.org"));
    assert.equal(exchange.mock.callCount(), 1);
    assert.equal(response.headers.get("location"), "http://localhost/account/pending");
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  });

  it("sends confirmed students through the same approval check without a reset marker", async (context) => {
    context.mock.method(auth, "exchangeCodeForSession", async () => ({
      role: "student" as const,
      userId: "confirmed-user",
      recovery: false,
    }));
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=valid-test-code"));
    assert.equal(response.headers.get("location"), "http://localhost/account/pending");
    assert.equal(response.cookies.get(RECOVERY_COOKIE), undefined);
  });

  it("sends password-reset links to the reset page with a short-lived marker", async (context) => {
    context.mock.method(auth, "exchangeCodeForSession", async () => ({
      role: "student" as const,
      userId: "recovering-user",
      recovery: true,
    }));
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=reset-code"));
    assert.equal(response.headers.get("location"), "http://localhost/reset-password");
    const marker = response.cookies.get(RECOVERY_COOKIE);
    assert.equal(marker?.value, "recovering-user");
    assert.equal(marker?.httpOnly, true);
    assert.equal(marker?.maxAge, RECOVERY_COOKIE_MAX_AGE_SECONDS);
  });

  it("sends missing, expired, or failed codes to the login error state", async (context) => {
    const exchange = context.mock.method(auth, "exchangeCodeForSession", async () => null);
    const missing = await confirmSignup(new NextRequest("http://localhost/auth/callback"));
    assert.equal(exchange.mock.callCount(), 0);
    const expired = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=expired"));
    exchange.mock.mockImplementation(async () => { throw new Error("Network failure"); });
    const failed = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=failed"));
    for (const response of [missing, expired, failed]) {
      assert.equal(response.headers.get("location"), "http://localhost/login?confirmation=failed");
    }
    const used = await confirmSignup(new NextRequest(
      "http://localhost/auth/callback?error=access_denied&error_code=otp_expired",
    ));
    assert.equal(used.headers.get("location"), "http://localhost/login?confirmation=expired");
  });
});
