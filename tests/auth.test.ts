import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { GET as confirmSignup } from "../app/auth/callback/route";
import { auth } from "../lib/auth/server";
import { RECOVERY_COOKIE, RECOVERY_COOKIE_MAX_AGE_SECONDS } from "../lib/auth/recovery";
import { requestPasswordReset, signIn, signUp } from "../lib/auth/supabaseAuth";
import { createBrowserClient } from "@supabase/ssr";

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
    const classCode = await middleware(new NextRequest("http://localhost/class-code"));
    assert.equal(classCode.headers.get("location"), "http://localhost/login");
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

  function mockUserLookup(context: { mock: { method: typeof import("node:test").mock.method } }, user: object) {
    context.mock.method(globalThis, "fetch", async (input: string) => {
      assert.equal(new URL(input).pathname, "/auth/v1/user");
      return Response.json(user);
    });
  }

  it("keeps students on the class code page", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const metadata = { role: "student" };
    mockUserLookup(context, signedInRequest("/", metadata).user);
    for (const path of ["/sessions/new", "/dashboard", "/clients", "/students", "/assignments", "/grades"]) {
      const educatorPage = await middleware(signedInRequest(path, metadata).request);
      assert.equal(educatorPage.headers.get("location"), "http://localhost/class-code", path);
    }
    const api = await middleware(signedInRequest("/api/chat", metadata).request);
    assert.equal(api.status, 403);
    const classCode = await middleware(signedInRequest("/class-code", metadata).request);
    assert.equal(classCode.status, 200);
    const reset = await middleware(signedInRequest("/reset-password", metadata).request);
    assert.equal(reset.status, 200);
  });

  it("keeps the forgot-password page public", async () => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const forgot = await middleware(new NextRequest("http://localhost/forgot-password"));
    assert.equal(forgot.status, 200);
  });

  it("sends educators and legacy accounts away from the class code page", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    for (const metadata of [{ role: "educator" }, {}]) {
      mockUserLookup(context, signedInRequest("/", metadata).user);
      const classCode = await middleware(signedInRequest("/class-code", metadata).request);
      assert.equal(classCode.headers.get("location"), "http://localhost/dashboard");
      const dashboard = await middleware(signedInRequest("/dashboard", metadata).request);
      assert.equal(dashboard.status, 200);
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
      if (path === "/auth/v1/token")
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
    assert.deepEqual(await signIn(credentials, "student", testClient()), { ok: true, redirectTo: "/class-code" });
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
});

describe("account creation", () => {
  function testClient() {
    return createBrowserClient("https://test.supabase.co", "test-publishable-key", {
      isSingleton: false,
      cookies: { getAll: () => [], setAll: () => {} },
    });
  }

  it("requests confirmation with a PKCE callback and grants no access before confirmation", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    const user = { id: "signup-user", email: "learner@example.com", identities: [] };
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      const url = new URL(input);
      assert.equal(url.pathname, "/auth/v1/signup");
      assert.equal(url.searchParams.get("redirect_to"), "http://localhost:3000/auth/callback");
      const body = JSON.parse(String(init.body));
      assert.equal(body.email, user.email);
      assert.equal(typeof body.code_challenge, "string");
      assert.deepEqual(body.data, { role: "student" });
      return Response.json(user);
    });
    const result = await signUp({ email: user.email, password: "test-password-only" }, "http://localhost:3000", testClient(), "student");
    assert.deepEqual(result, { ok: true, confirmationRequired: true });
  });

  it("shows actionable errors when signup is disabled or email is rate limited", async (context) => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    let code = "signup_disabled";
    context.mock.method(globalThis, "fetch", async () => Response.json(
      { code, msg: "Do not expose raw server details" },
      { status: 422, headers: { "x-supabase-api-version": "2024-01-01" } },
    ));
    const credentials = { email: "learner@example.com", password: "test-password-only" };
    const disabled = await signUp(credentials, "http://localhost:3000", testClient());
    assert.equal(disabled.ok, false);
    assert.match("message" in disabled ? disabled.message : "", /disabled/);
    code = "over_email_send_rate_limit";
    const limited = await signUp(credentials, "http://localhost:3000", testClient());
    assert.equal(limited.ok, false);
    assert.match("message" in limited ? limited.message : "", /wait/);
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

describe("signup confirmation callback", () => {
  it("exchanges a valid code and redirects only to the educator dashboard", async (context) => {
    const exchange = context.mock.method(auth, "exchangeCodeForSession", async (code: string) => {
      assert.equal(code, "valid-test-code");
      return { role: "educator" as const, userId: "confirmed-user", recovery: false };
    });
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=valid-test-code&next=https://example.org"));
    assert.equal(exchange.mock.callCount(), 1);
    assert.equal(response.headers.get("location"), "http://localhost/dashboard");
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  });

  it("sends confirmed students to the class code page", async (context) => {
    context.mock.method(auth, "exchangeCodeForSession", async () => ({
      role: "student" as const,
      userId: "confirmed-user",
      recovery: false,
    }));
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=valid-test-code"));
    assert.equal(response.headers.get("location"), "http://localhost/class-code");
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
