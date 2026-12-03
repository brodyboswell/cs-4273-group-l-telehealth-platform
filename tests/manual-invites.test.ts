import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { generateManualInvitation, invitationOrigin } from "../lib/auth/manualInvites";

const client = () => createClient("https://test.supabase.co", "test-server-secret", {
  auth: { persistSession: false, autoRefreshToken: false },
});

describe("manual invitation links", () => {
  it("generates an invite without sending email, and builds the app acceptance link", async context => {
    const calls: string[] = [];
    context.mock.method(globalThis, "fetch", async (input: string, init: RequestInit) => {
      const url = new URL(input);
      calls.push(url.pathname);
      assert.equal(init.method, "POST");
      assert.equal(url.pathname, "/auth/v1/admin/generate_link");
      assert.deepEqual(JSON.parse(String(init.body)), { type: "invite", email: "student@example.com" });
      return Response.json({
        hashed_token: "test-private-invite-token", verification_type: "invite",
        action_link: "https://test.supabase.co/auth/v1/verify?old-style-link",
        id: "invited-student",
      });
    });
    const result = await generateManualInvitation(client(), " student@example.com ", "https://practice.example.com");
    assert.equal(result, "https://practice.example.com/auth/invite?token_hash=test-private-invite-token");
    assert.equal(calls.length, 1);
    assert.doesNotMatch(result, /test-server-secret|action_link/);
  });

  it("rejects invalid inputs before creating any account", async context => {
    const fetch = context.mock.method(globalThis, "fetch", async () => { throw new Error("Unexpected network request"); });
    for (const [email, origin] of [
      ["bad-address", "https://practice.example.com"],
      ["student@example.com", "https://practice.example.com/login"],
      ["student@example.com", "https://user:password@practice.example.com"],
      ["student@example.com", "http://practice.example.com"],
      ["student@example.com", "https://practice.example.com?redirect=evil"],
    ]) await assert.rejects(generateManualInvitation(client(), email, origin));
    assert.equal(fetch.mock.callCount(), 0);
    assert.equal(invitationOrigin("http://localhost:3000"), "http://localhost:3000");
  });

  it("does not expose provider error details or return the wrong verification type", async context => {
    let fail = true;
    context.mock.method(globalThis, "fetch", async () => fail
      ? Response.json({ msg: "Sensitive provider error details" }, { status: 422 })
      : Response.json({ hashed_token: "test-private-token", verification_type: "recovery" }));
    await assert.rejects(generateManualInvitation(client(), "student@example.com", "https://practice.example.com"), error => {
      assert.ok(error instanceof Error);
      assert.doesNotMatch(error.message, /Sensitive provider/);
      return true;
    });
    fail = false;
    await assert.rejects(generateManualInvitation(client(), "student@example.com", "https://practice.example.com"), /valid invitation/);
  });
});
