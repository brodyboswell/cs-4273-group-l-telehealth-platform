import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseNewPassword, parsePasswordChange } from "../lib/auth/password";
import { parseResetCode } from "../lib/auth/resetCode";
import {
  parseEducatorProfile,
  profileDisplayName,
  readEducatorProfile,
} from "../lib/auth/profile";

describe("password change", () => {
  const valid = { currentPassword: "old-secret", newPassword: "new-secret", confirmPassword: "new-secret" };

  it("accepts a matching new password", () => {
    assert.deepEqual(parsePasswordChange(valid), {
      ok: true,
      change: { currentPassword: "old-secret", newPassword: "new-secret" },
    });
  });

  it("rejects missing, short, reused, overlong, or mismatched passwords", () => {
    const errors = (input: object) => {
      const result = parsePasswordChange({ ...valid, ...input });
      return result.ok ? {} : result.errors;
    };
    assert.ok(errors({ currentPassword: "" }).currentPassword);
    assert.ok(errors({ newPassword: "short", confirmPassword: "short" }).newPassword);
    assert.ok(errors({ newPassword: "old-secret", confirmPassword: "old-secret" }).newPassword);
    assert.ok(errors({ newPassword: "é".repeat(40), confirmPassword: "é".repeat(40) }).newPassword);
    assert.ok(errors({ confirmPassword: "different" }).confirmPassword);
  });

  it("checks a reset password without asking for the current one", () => {
    assert.deepEqual(parseNewPassword({ newPassword: "new-secret", confirmPassword: "new-secret" }), {
      ok: true,
      newPassword: "new-secret",
    });
    assert.equal(parseNewPassword({ newPassword: "short", confirmPassword: "short" }).ok, false);
    assert.equal(parseNewPassword({ newPassword: "new-secret", confirmPassword: "other" }).ok, false);
  });
});

describe("password reset code", () => {
  it("accepts 6 to 10 digits and tolerates pasted spaces or dashes", () => {
    assert.deepEqual(parseResetCode({ email: " a@ou.edu ", code: "123 456" }), {
      ok: true,
      email: "a@ou.edu",
      code: "123456",
    });
    assert.equal(parseResetCode({ email: "a@ou.edu", code: "12-34-56-78-90" }).ok, true);
  });

  it("rejects malformed emails and codes", () => {
    const result = parseResetCode({ email: "not-an-email", code: "12ab" });
    assert.deepEqual(Object.keys(result.ok ? {} : result.errors).sort(), ["code", "email"]);
    assert.equal(parseResetCode({ email: "a@ou.edu", code: "12345" }).ok, false);
    assert.equal(parseResetCode({ email: "a@ou.edu", code: "" }).ok, false);
  });
});

describe("educator profile", () => {
  it("normalizes a valid title and name", () => {
    assert.deepEqual(parseEducatorProfile({ title: "Dr.", firstName: "  Ana  María ", lastName: "O'Neil-Smith" }), {
      ok: true,
      profile: { title: "Dr.", firstName: "Ana María", lastName: "O'Neil-Smith" },
    });
  });

  it("reports each missing or invalid field", () => {
    const result = parseEducatorProfile({ title: "Sir", firstName: "", lastName: "123" });
    assert.equal(result.ok, false);
    assert.deepEqual(Object.keys(result.ok ? {} : result.errors).sort(), ["firstName", "lastName", "title"]);
    assert.equal(parseEducatorProfile({ title: "Ms.", firstName: "A".repeat(51), lastName: "Lee" }).ok, false);
    assert.equal(parseEducatorProfile(null).ok, false);
  });

  it("reads saved metadata and treats incomplete metadata as not set up", () => {
    const user = { user_metadata: { role: "educator", title: "Prof.", first_name: "Sam", last_name: "Rivera" } };
    const profile = readEducatorProfile(user);
    assert.deepEqual(profile, { title: "Prof.", firstName: "Sam", lastName: "Rivera" });
    assert.equal(profileDisplayName(profile!), "Prof. Sam Rivera");
    assert.equal(readEducatorProfile({ user_metadata: { role: "educator", first_name: "Sam" } }), null);
    assert.equal(readEducatorProfile(null), null);
  });
});
