import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import { GET as confirmSignup } from "../app/auth/callback/route";
import { auth } from "../lib/auth/server";
import { setInvitedPassword } from "../lib/auth/supabaseAuth";
import { createClient } from "@supabase/supabase-js";
import { POST as acceptInvitation } from "../app/auth/invite/accept/route";
import SetPasswordPage from "../app/auth/set-password/page";
import SignupPage from "../app/signup/page";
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
    assert.equal(signup.status, 307);
    assert.equal(signup.headers.get("location"), "http://localhost/login");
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
    const login = await middleware(new NextRequest("http://localhost/login"));
    assert.equal(login.status, 200);
    assert.match(login.headers.get("cache-control") ?? "", /no-store/);
    const signup = await middleware(new NextRequest("http://localhost/signup"));
    assert.equal(signup.status, 307);
    assert.equal(signup.headers.get("location"), "http://localhost/login");
  });
});

describe("invitation-only access", () => {
  const tokenHash = "test-invitation-hash";
  function inviteRequest(body = tokenHash, origin = "http://localhost") {
    return new NextRequest("http://localhost/auth/invite/accept?next=https://example.org", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin },
      body: new URLSearchParams({ token_hash: body }),
    });
  }

  it("retires the signup page and requires a session before setting a password", async context => {
    assert.throws(SignupPage, /NEXT_REDIRECT/);
    context.mock.method(auth, "getUser", async () => null);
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
    assert.deepEqual(await setInvitedPassword("test-password-only", supabase), { ok: true, redirectTo: "/sessions/new" });
    fail = true;
    const result = await setInvitedPassword("test-password-only", supabase);
    assert.equal(result.ok, false);
    assert.match("message" in result ? result.message : "", /stronger/);
    assert.equal(updates, 2);
  });
});

describe("legacy code confirmation callback", () => {
  it("exchanges a valid code and redirects only to session setup", async (context) => {
    const exchange = context.mock.method(auth, "exchangeCodeForSession", async (code: string) => {
      assert.equal(code, "valid-test-code");
      return true;
    });
    const response = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=valid-test-code&next=https://example.org"));
    assert.equal(exchange.mock.callCount(), 1);
    assert.equal(response.headers.get("location"), "http://localhost/sessions/new");
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  });

  it("sends missing, expired, or failed codes to the login error state", async (context) => {
    const exchange = context.mock.method(auth, "exchangeCodeForSession", async () => false);
    const missing = await confirmSignup(new NextRequest("http://localhost/auth/callback"));
    assert.equal(exchange.mock.callCount(), 0);
    const expired = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=expired"));
    exchange.mock.mockImplementation(async () => { throw new Error("Network failure"); });
    const failed = await confirmSignup(new NextRequest("http://localhost/auth/callback?code=failed"));
    for (const response of [missing, expired, failed]) {
      assert.equal(response.headers.get("location"), "http://localhost/login?confirmation=failed");
    }
  });
});
