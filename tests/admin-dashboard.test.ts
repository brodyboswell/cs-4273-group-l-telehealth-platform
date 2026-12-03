import assert from "node:assert/strict";
import { after, afterEach, describe, it } from "node:test";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createClient } from "@supabase/supabase-js";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { NextRequest } from "next/server";
import { auth } from "../lib/auth/server";
import { isAdministrator } from "../lib/auth/adminAccess";
import { adminData, createAdminStore, UnsupportedSessionError } from "../lib/admin/store";
import { middleware } from "../middleware";
import { PATCH as updateAccountAccess } from "../app/api/admin/accounts/[userId]/access/route";
import { POST as approve } from "../app/api/admin/accounts/[userId]/approve/route";
import { GET as adminTranscript } from "../app/api/admin/transcripts/[sessionId]/route";
import { GET as learnerTranscript } from "../app/api/transcripts/[sessionId]/route";
import { GET as access } from "../app/api/account/access/route";
import AdminAccountsPage from "../app/admin/page";
import AdminSessionPage from "../app/admin/sessions/[sessionId]/page";
import AdminSessionsPage from "../app/admin/sessions/page";
import { setTranscriptDatabaseForTests } from "../lib/chat/transcriptDb";
import { setFeedbackDatabaseForTests, feedbackHash } from "../lib/grading/feedbackStore";
import { gradeTranscript } from "../lib/grading/grader";
import type { Transcript } from "../lib/chat/types";

const admin = { id: "72b2f935-30da-48ab-a419-d1b8e114adc7", email: "devacc@example.com" };
const student = { id: "00000000-0000-4000-8000-000000000001", email: "student@example.com" };
const now = "2026-12-03T12:00:00Z";
const transcript: Transcript = {
  sessionId: "admin-review-session", ownerId: student.id, name: "Student practice",
  personaId: "test-persona", personaName: "Jacob", createdAt: now, updatedAt: now,
  entries: [{ seq: 1, speaker: "learner", text: "A recorded question", timestamp: now }, { seq: 2, speaker: "virtual_client", text: "A recorded answer", timestamp: now }],
};
const oldMode = process.env.PRACTICE_STORAGE;
const oldUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const oldKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const previousReact = (globalThis as { React?: typeof React }).React;
Object.assign(globalThis, { React });
after(() => {
  if (previousReact) Object.assign(globalThis, { React: previousReact });
  else delete (globalThis as { React?: typeof React }).React;
});
afterEach(() => {
  setTranscriptDatabaseForTests(null);
  setFeedbackDatabaseForTests(null);
  for (const [key, value] of [["PRACTICE_STORAGE", oldMode], ["NEXT_PUBLIC_SUPABASE_URL", oldUrl], ["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", oldKey]]) {
    if (value === undefined) delete process.env[key!]; else process.env[key!] = value;
  }
});
function token(user: { id: string }) {
  return [Buffer.from("{}").toString("base64url"), Buffer.from(JSON.stringify({ sub: user.id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url"), Buffer.from("test-signature").toString("base64url")].join(".");
}
function request(path: string, user = admin) {
  const session = { access_token: token(user), refresh_token: "test-refresh", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user };
  return new NextRequest(`http://localhost${path}`, { headers: { cookie: `sb-test-auth-token=base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}` } });
}
const approveRequest = (origin = "http://localhost") => new Request(`http://localhost/api/admin/accounts/${student.id}/approve`, { method: "POST", headers: { origin } });
const params = { params: Promise.resolve({ userId: student.id }) };

function render(node: React.ReactNode): string {
  return renderToStaticMarkup(React.createElement(AppRouterContext.Provider, {
    value: { back() {}, forward() {}, refresh() {}, push() {}, replace() {}, prefetch() {} },
  }, node));
}
function accessRequest(body: unknown, origin = "http://localhost") {
  return new Request(`http://localhost/api/admin/accounts/${student.id}/access`, {
    method: "PATCH", headers: { origin, "content-type": "application/json" }, body: JSON.stringify(body),
  });
}

describe("administrator account authorization", () => {
  it("requires both the fixed UID and email, never a metadata role or matching email alone", () => {
    assert.equal(isAdministrator(admin), true);
    assert.equal(isAdministrator({ ...student, email: admin.email }), false);
    assert.equal(isAdministrator({ ...admin, email: student.email }), false);
    assert.equal(isAdministrator({ id: admin.id }), false);
  });

  it("validates the user with Supabase and also requires approval on every request", async context => {
    let current = { ...admin, user_metadata: { role: "admin" } };
    let approved = true;
    context.mock.method(globalThis, "fetch", async (input: string) => new URL(input).pathname === "/auth/v1/user"
      ? Response.json(current) : Response.json({ approved }));
    const client = createClient("https://test.supabase.co", "test-key", { auth: { persistSession: false, autoRefreshToken: false } });
    await client.auth.setSession({ access_token: token(admin), refresh_token: "test-refresh" });
    assert.equal((await auth.getAdminUser(client))?.id, admin.id);
    approved = false;
    assert.equal(await auth.getAdminUser(client), null);
    approved = true;
    current = { ...student, email: admin.email, user_metadata: { role: "admin" } };
    assert.equal(await auth.getAdminUser(client), null);
  });

  it("blocks other accounts at middleware and allows only the configured approved administrator", async context => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
    let current = student;
    context.mock.method(globalThis, "fetch", async (input: string) => new URL(input).pathname === "/auth/v1/user" ? Response.json(current) : Response.json({ approved: true }));
    for (const path of ["/admin", "/admin/sessions", `/api/admin/accounts/${student.id}/approve`])
      assert.equal((await middleware(request(path, student))).status, 403);
    current = admin;
    const response = await middleware(request("/admin"));
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
  });

  it("denies direct API/page requests without touching privileged data", async context => {
    context.mock.method(auth, "getAdminUser", async () => null);
    const update = context.mock.method(adminData, "approveAccount", async () => true);
    const read = context.mock.method(adminData, "readSession", async () => ({ transcript, learnerEmail: student.email }));
    const list = context.mock.method(adminData, "listAccounts", async () => []);
    assert.equal((await approve(approveRequest(), params)).status, 403);
    assert.equal((await adminTranscript(new Request("http://localhost/api/admin/transcripts/admin-review-session"), { params: Promise.resolve({ sessionId: transcript.sessionId }) })).status, 403);
    await assert.rejects(AdminAccountsPage({ searchParams: Promise.resolve({}) }), /NEXT_HTTP_ERROR_FALLBACK;404/);
    await assert.rejects(AdminSessionPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }), /NEXT_HTTP_ERROR_FALLBACK;404/);
    assert.equal(update.mock.callCount() + read.mock.callCount() + list.mock.callCount(), 0);
    assert.deepEqual(await (await access()).json(), { isAdmin: false });
  });
});

describe("administration actions and session review", () => {
  it("approves only the selected account and rejects cross-origin/invalid IDs", async context => {
    context.mock.method(auth, "getAdminUser", async () => admin);
    const update = context.mock.method(adminData, "approveAccount", async (id: string) => {
      assert.equal(id, student.id);
      return true;
    });
    assert.equal((await approve(approveRequest("https://other.example"), params)).status, 403);
    assert.equal((await approve(approveRequest(), { params: Promise.resolve({ userId: "bad-id" }) })).status, 400);
    const response = await approve(approveRequest(), params);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { approved: true });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(update.mock.callCount(), 1);
    update.mock.mockImplementation(async () => false);
    assert.equal((await approve(approveRequest(), params)).status, 404);
  });

  it("restricts access edits to same-origin administrator requests with a boolean status", async context => {
    const administrator = context.mock.method(auth, "getAdminUser", async (): Promise<{ id: string } | null> => null);
    const update = context.mock.method(adminData, "setAccountApproval", async () => true);
    assert.equal((await updateAccountAccess(accessRequest({ approved: false }), params)).status, 403);
    administrator.mock.mockImplementation(async () => admin);
    assert.equal((await updateAccountAccess(accessRequest({ approved: false }, "https://other.example"), params)).status, 403);
    for (const body of [{}, { approved: "false" }, { approved: false, email: "other@example.com" }, null])
      assert.equal((await updateAccountAccess(accessRequest(body), params)).status, 400);
    assert.equal((await updateAccountAccess(accessRequest({ approved: false }), { params: Promise.resolve({ userId: admin.id }) })).status, 409);
    assert.equal(update.mock.callCount(), 0);
  });

  it("removes approval from existing sessions and permits reapproval without changing saved transcripts", async context => {
    let approved = true;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://test.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "test-key";
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "setAccountApproval", async (id: string, next: boolean) => {
      assert.equal(id, student.id);
      approved = next;
      return true;
    });
    context.mock.method(globalThis, "fetch", async (input: string) => new URL(input).pathname === "/auth/v1/user" ? Response.json(student) : Response.json({ approved }));
    const client = createClient("https://test.supabase.co", "test-key", { auth: { persistSession: false, autoRefreshToken: false } });
    await client.auth.setSession({ access_token: token(student), refresh_token: "test-refresh" });
    assert.equal((await auth.getUser(client))?.id, student.id);
    const response = await updateAccountAccess(accessRequest({ approved: false }), params);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { approved: false });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(await auth.getUser(client), null);
    assert.equal((await middleware(request("/api/transcripts", student))).status, 403);
    assert.equal((await middleware(request("/sessions", student))).headers.get("location"), "http://localhost/account/pending");
    assert.equal((await updateAccountAccess(accessRequest({ approved: true }), params)).status, 200);
    assert.equal((await auth.getUser(client))?.id, student.id);
  });

  it("does not show access-removal controls for the administrator's own account", async context => {
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "listAccounts", async () => [{ userId: admin.id, email: admin.email, approved: true, createdAt: now }]);
    const html = render(await AdminAccountsPage({ searchParams: Promise.resolve({ status: "all" }) }));
    assert.match(html, /Administrator account/);
    assert.doesNotMatch(html, /Remove approval/);
  });

  it("loads paginated filtered accounts and surfaces data failures", async context => {
    context.mock.method(auth, "getAdminUser", async () => admin);
    const list = context.mock.method(adminData, "listAccounts", async (filters: Parameters<typeof adminData.listAccounts>[0]) => {
      assert.equal(filters.offset, 20);
      assert.equal(filters.limit, 21);
      assert.equal(filters.search, "student");
      assert.equal(filters.status, "approved");
      return [{ userId: student.id, email: student.email, approved: true, createdAt: now }];
    });
    const html = render(await AdminAccountsPage({ searchParams: Promise.resolve({ page: "2", search: "student", status: "approved" }) }));
    assert.match(html, /student@example.com/);
    assert.match(html, /Approved/);
    assert.match(html, /View sessions/);
    assert.match(html, /Remove approval/);
    assert.match(html, /Copy registration link/);
    assert.match(html, /cs-4273-group-l-telehealth-platform.vercel.app\/signup/);
    list.mock.mockImplementation(async () => { throw new Error("Unavailable"); });
    await assert.rejects(AdminAccountsPage({ searchParams: Promise.resolve({}) }), /Unavailable/);
  });

  it("reviews another learner's transcript/feedback and uses separate privileged downloads", async context => {
    process.env.PRACTICE_STORAGE = "supabase";
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "readSession", async () => ({ transcript, learnerEmail: student.email }));
    const report = await gradeTranscript(transcript, { LLM_PROVIDER: "mock" });
    setFeedbackDatabaseForTests({
      read: async (id, owner) => {
        assert.equal(id, transcript.sessionId);
        assert.equal(owner, student.id);
        return { report, transcriptHash: feedbackHash(transcript), transcriptEntryCount: 2, transcriptUpdatedAt: now };
      },
      insert: async () => {},
    });
    const html = render(await AdminSessionPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
    assert.match(html, /student@example.com/);
    assert.match(html, /Saved feedback/);
    assert.match(html, /A recorded answer/);
    assert.match(html, /\/api\/admin\/transcripts\//);
    const response = await adminTranscript(new Request(`http://localhost/api/admin/transcripts/${transcript.sessionId}?format=txt&download=1`), { params: Promise.resolve({ sessionId: transcript.sessionId }) });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /A recorded question/);
    assert.match(response.headers.get("content-disposition") ?? "", /attachment/);
    // Administrator review does not weaken the existing learner-only endpoint.
    context.mock.method(auth, "getUser", async () => admin);
    setTranscriptDatabaseForTests({ read: async () => transcript, append: async () => transcript, insertIfAbsent: async () => {}, listOwned: async () => [] });
    assert.equal((await learnerTranscript(new Request(`http://localhost/api/transcripts/${transcript.sessionId}`), { params: Promise.resolve({ sessionId: transcript.sessionId }) })).status, 404);
  });

  it("filters sessions by learner without returning unrelated owners", async context => {
    process.env.PRACTICE_STORAGE = "supabase";
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "listSessions", async (filters: Parameters<typeof adminData.listSessions>[0]) => {
      assert.equal(filters.ownerId, student.id);
      return [{ sessionId: transcript.sessionId, name: transcript.name!, personaName: "Jacob", ownerId: student.id, learnerEmail: student.email, createdAt: now }];
    });
    const html = render(await AdminSessionsPage({ searchParams: Promise.resolve({ owner: student.id }) }));
    assert.match(html, /Student session logs/);
    assert.match(html, /student@example.com/);
  });

  it("lists valid and unsupported records together without hiding other sessions", async context => {
    const badId = "legacy-invalid-session";
    const badOwnerId = "owner-mismatch-session";
    const rows = [
      { session_id: transcript.sessionId, owner_id: student.id, data: transcript, created_at: now },
      { session_id: badId, owner_id: student.id, data: { old_format: true }, created_at: now },
      { session_id: badOwnerId, owner_id: student.id, data: { ...transcript, sessionId: badOwnerId, ownerId: admin.id }, created_at: now },
    ];
    context.mock.method(globalThis, "fetch", async (input: string) => {
      const url = new URL(input);
      if (url.pathname === "/rest/v1/account_access") return Response.json([{ user_id: student.id, email: student.email }]);
      assert.equal(url.pathname, "/rest/v1/practice_transcripts");
      const id = url.searchParams.get("session_id")?.replace(/^eq\./, "");
      return Response.json(id ? rows.find(row => row.session_id === id) : rows);
    });
    const client = createClient("https://test.supabase.co", "test-service-key", { auth: { persistSession: false, autoRefreshToken: false } });
    const store = createAdminStore(client);
    const sessions = await store.listSessions({ offset: 0, limit: 21 });
    assert.equal(sessions.length, 3);
    assert.equal(sessions[0].unavailable, false);
    assert.equal(sessions[0].name, "Student practice");
    assert.deepEqual(sessions.slice(1).map(session => session.unavailable), [true, true]);
    assert.equal(sessions[1].sessionId, badId);
    assert.equal(sessions[1].learnerEmail, student.email);
    await assert.rejects(store.readSession(badId), UnsupportedSessionError);
    await assert.rejects(store.readSession(badOwnerId), UnsupportedSessionError);
    assert.deepEqual((await store.readSession(transcript.sessionId))?.transcript, transcript);
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "listSessions", async () => sessions);
    process.env.PRACTICE_STORAGE = "supabase";
    const html = render(await AdminSessionsPage({ searchParams: Promise.resolve({}) }));
    assert.match(html, /Student practice/);
    assert.match(html, /Needs review/);
    assert.match(html, /other sessions are still available/);
  });

  it("shows a review notice for an unsupported record and blocks its transcript download", async context => {
    context.mock.method(auth, "getAdminUser", async () => admin);
    context.mock.method(adminData, "readSession", async () => { throw new UnsupportedSessionError("Unsupported"); });
    process.env.PRACTICE_STORAGE = "supabase";
    const html = render(await AdminSessionPage({ params: Promise.resolve({ sessionId: transcript.sessionId }) }));
    assert.match(html, /This session needs review/);
    assert.match(html, /admin-review-session/);
    const response = await adminTranscript(new Request(`http://localhost/api/admin/transcripts/${transcript.sessionId}`), { params: Promise.resolve({ sessionId: transcript.sessionId }) });
    assert.equal(response.status, 422);
    assert.match((await response.json()).error, /needs review/);
  });

  it("database operations update only approval and apply filters on the server", async context => {
    const client = createClient("https://test.supabase.co", "test-service-key", { auth: { persistSession: false, autoRefreshToken: false } });
    let updates = 0;
    let desired = true;
    context.mock.method(globalThis, "fetch", async (input: string, init?: RequestInit) => {
      const url = new URL(input);
      assert.equal(url.pathname, "/rest/v1/account_access");
      if (init?.method === "PATCH") {
        updates++;
        assert.deepEqual(JSON.parse(String(init.body)), { approved: desired });
        assert.equal(url.searchParams.get("user_id"), `eq.${student.id}`);
        return Response.json({ user_id: student.id });
      }
      assert.equal(url.searchParams.get("approved"), "eq.false");
      assert.equal(url.searchParams.get("email"), "ilike.%student%");
      return Response.json([{ user_id: student.id, email: student.email, approved: false, created_at: now }]);
    });
    const store = createAdminStore(client);
    assert.equal(await store.approveAccount(student.id), true);
    assert.equal(updates, 1);
    desired = false;
    assert.equal(await store.setAccountApproval(student.id, false), true);
    assert.equal(updates, 2);
    assert.equal((await store.listAccounts({ offset: 0, limit: 21, status: "pending", search: "student" }))[0].userId, student.id);
  });
});
