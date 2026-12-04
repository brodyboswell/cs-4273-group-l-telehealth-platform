import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { POST as startSession } from "../app/api/sessions/route";
import { roleMayOpen } from "../lib/auth/authTypes";
import { auth } from "../lib/auth/server";
import {
  CLASS_CODE_ALPHABET,
  CLASS_CODE_LENGTH,
  generateClassCode,
  MAX_CLASS_NAME_LENGTH,
  normalizeClassCode,
  parseClassName,
} from "../lib/educator/validation";

describe("class codes", () => {
  it("generates codes from the unambiguous alphabet", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateClassCode();
      assert.equal(code.length, CLASS_CODE_LENGTH);
      assert.ok([...code].every((char) => CLASS_CODE_ALPHABET.includes(char)), code);
      assert.equal(normalizeClassCode(code), code);
    }
    assert.doesNotMatch(CLASS_CODE_ALPHABET, /[01ILO]/);
  });

  it("skips random bytes that would bias the alphabet", () => {
    const sequence = [255, 250, 248, 0, 1, 2, 3, 4, 5];
    const code = generateClassCode((bytes) => {
      bytes.fill(255);
      sequence.forEach((value, index) => (bytes[index] = value));
    });
    assert.equal(code, CLASS_CODE_ALPHABET.slice(0, CLASS_CODE_LENGTH));
  });

  it("accepts typed codes with spaces, dashes, and lowercase letters", () => {
    assert.equal(normalizeClassCode(" k7m-pq2 "), "K7MPQ2");
    assert.equal(normalizeClassCode("k7m pq2"), "K7MPQ2");
  });

  it("rejects codes of the wrong length or with ambiguous characters", () => {
    for (const value of ["", "K7MPQ", "K7MPQ22", "K7MPO2", "K7MPQ1", "K7MP!2", 123456, null])
      assert.equal(normalizeClassCode(value), null, String(value));
  });
});

describe("class names", () => {
  it("trims and collapses whitespace", () => {
    assert.deepEqual(parseClassName("  SWK  5013 \n Spring "), { ok: true, name: "SWK 5013 Spring" });
  });

  it("requires a name within the length limit", () => {
    assert.equal(parseClassName("   ").ok, false);
    assert.equal(parseClassName(undefined).ok, false);
    assert.equal(parseClassName("x".repeat(MAX_CLASS_NAME_LENGTH)).ok, true);
    assert.equal(parseClassName("x".repeat(MAX_CLASS_NAME_LENGTH + 1)).ok, false);
  });
});

describe("role routes", () => {
  it("gives students courses, practice, their session logs, and APIs only", () => {
    for (const path of ["/welcome", "/courses", "/courses/abc", "/courses/settings", "/practice/s-12345678", "/sessions", "/sessions/s-12345678", "/api/chat"])
      assert.equal(roleMayOpen("student", path), true, path);
    for (const path of ["/sessions/new", "/dashboard", "/classes", "/students", "/grades", "/review/s-12345678", "/settings", "/coursesx"])
      assert.equal(roleMayOpen("student", path), false, path);
  });

  it("keeps educators out of student courses only", () => {
    assert.equal(roleMayOpen("educator", "/courses"), false);
    assert.equal(roleMayOpen("educator", "/courses/abc"), false);
    for (const path of ["/dashboard", "/classes", "/review/s-12345678", "/sessions/new", "/coursesx"])
      assert.equal(roleMayOpen("educator", path), true, path);
  });
});

describe("student session start", () => {
  it("requires an assignment instead of accepting a client from the request", async (context) => {
    context.mock.method(auth, "getUser", async () => ({ id: "student-1", user_metadata: { role: "student" } }));
    const response = await startSession(
      new Request("http://localhost/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          requestId: "1b4e28ba-2fa1-41d2-883f-0016d3cca427",
          client: { name: "Sam", gender: "Boy", age: 10, scenario: "Test", avatar: "/avatars/boy-1.svg" },
        }),
      }),
    );
    assert.equal(response.status, 403);
    assert.match((await response.json()).error, /Courses page/);
  });
});
