import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { hasAccountApproval } from "../lib/auth/approval";
import { auth } from "../lib/auth/server";
import { registerAccount } from "../lib/auth/supabaseAuth";
import { middleware } from "../middleware";
import PendingAccountPage from "../app/account/pending/page";
import { POST as startSession } from "../app/api/sessions/route";
import { GET as listSessions } from "../app/api/transcripts/route";

const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const oldKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
afterEach(() => {
  if (oldUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  else process.env.NEXT_PUBLIC_SUPABASE_URL = oldUrl;
  if (oldKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = oldKey;
});
const user = { id: "student-123", email: "student@example.com", app_metadata: {}, user_metadata: {} };
const jwt = [Buffer.from("{}").toString("base64url"), Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), Buffer.from("test-signature").toString("base64url")].join(".");
const session = { access_token: jwt, refresh_token: "test-refresh", expires_in: 3600, token_type: "bearer", user };
const client = () => createClient("https://test.supabase.co", "test-publishable-key", { auth: { persistSession: false, autoRefreshToken: false } });

function middlewareRequest(path: string) {
  const value = Buffer.from(JSON.stringify({ ...session, expires_at: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url");
  return new NextRequest(`http://localhost${path}`, { headers: { cookie: `sb-test-auth-token=base64-${value}` } });
}

describe("instructor approval", () => {
  it("registers with no role metadata and routes new sessions to the pending screen", async context => {
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      assert.equal(new URL(input).pathname, "/auth/v1/signup");
      const body = JSON.parse(String(init.body));
      assert.equal(body.email, user.email);
      assert.equal(body.password, "test-password-only");
      assert.equal(body.data?.approved, undefined);
      return Response.json(session);
    });
    assert.deepEqual(await registerAccount({ email: user.email, password: "test-password-only" }, client()), { ok: true, redirectTo: "/account/pending" });
  });

  it("does not pretend registration finished when email confirmation is still enabled", async context => {
    context.mock.method(globalThis, "fetch", async () => Response.json(user));
    const result = await registerAccount({ email: user.email, password: "test-password-only" }, client());
    assert.equal(result.ok, false);
    assert.match("message" in result ? result.message : "", /email confirmation/);
  });

  it("reads only the user's server-controlled approval; ignores self-assigned metadata", async context => {
    let approved = false;
    context.mock.method(globalThis, "fetch", async (input: string) => {
      const url = new URL(input);
      if (url.pathname === "/auth/v1/user") return Response.json({ ...user, user_metadata: { approved: true, role: "admin" } });
      assert.equal(url.pathname, "/rest/v1/account_access");
      assert.equal(url.searchParams.get("user_id"), `eq.${user.id}`);
      return Response.json({ approved });
    });
    const supabase = client();
    assert.equal((await supabase.auth.setSession({ access_token: jwt, refresh_token: "test-refresh" })).error, null);
    assert.equal(await auth.getUser(supabase), null);
    approved = true;
    assert.equal((await auth.getUser(supabase))?.id, user.id);
    approved = false;
    assert.equal(await auth.getUser(supabase), null);
  });

  it("fails closed when approval is missing or storage fails", async context => {
    let failure = false;
    context.mock.method(globalThis, "fetch", async () => failure
      ? Response.json({ message: "Table unavailable" }, { status: 400 })
      : Response.json(null));
    assert.equal(await hasAccountApproval(client(), user.id), false);
    failure = true;
    await assert.rejects(hasAccountApproval(client(), user.id), /approval is unavailable/);
  });

  it("blocks pending users at middleware, while allowing pending/logout/auth setup paths", async context => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-publishable-key";
    let approved = false;
    let failure = false;
    context.mock.method(globalThis, "fetch", async (input: string) => {
      const url = new URL(input);
      if (url.pathname === "/auth/v1/user") return Response.json(user);
      assert.equal(url.pathname, "/rest/v1/account_access");
      return failure ? Response.json({ message: "Unavailable" }, { status: 400 }) : Response.json({ approved });
    });
    const page = await middleware(middlewareRequest("/practice/s-pending"));
    assert.equal(page.headers.get("location"), "http://localhost/account/pending");
    for (const path of ["/api/sessions", "/api/transcripts", "/api/livekit-token", "/api/chat"]) {
      const response = await middleware(middlewareRequest(path));
      assert.equal(response.status, 403);
      assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    }
    for (const path of ["/signup", "/login", "/account/pending", "/auth/set-password"])
      assert.equal((await middleware(middlewareRequest(path))).status, 200);
    approved = true;
    assert.equal((await middleware(middlewareRequest("/sessions"))).status, 200);
    failure = true;
    assert.equal((await middleware(middlewareRequest("/api/transcripts"))).status, 503);
  });

  it("denies direct API calls even if middleware is bypassed", async context => {
    const supabase = client();
    context.mock.method(globalThis, "fetch", async (input: string) => new URL(input).pathname === "/auth/v1/user" ? Response.json(user) : Response.json({ approved: false }));
    await supabase.auth.setSession({ access_token: jwt, refresh_token: "test-refresh" });
    const realGetUser = auth.getUser;
    context.mock.method(auth, "getUser", () => realGetUser(supabase));
    assert.equal((await startSession(new Request("http://localhost/api/sessions", { method: "POST", body: "{}" }))).status, 401);
    assert.equal((await listSessions()).status, 401);
  });

  it("redirects signed-out users to login and approved users from the waiting screen to setup", async context => {
    const current = context.mock.method(auth, "getAuthenticatedUser", async (): Promise<{ id: string } | null> => null);
    await assert.rejects(PendingAccountPage(), /NEXT_REDIRECT/);
    current.mock.mockImplementation(async () => user);
    context.mock.method(auth, "isApproved", async () => true);
    await assert.rejects(PendingAccountPage(), /NEXT_REDIRECT/);
  });
});
