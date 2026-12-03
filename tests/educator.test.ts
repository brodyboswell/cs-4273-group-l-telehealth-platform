import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_CLIENT_NAME_LENGTH } from "../lib/chat/clientProfile";
import {
  duplicateClientName,
  formatDueDate,
  gradeTotal,
  isAssignmentStatus,
  isUuid,
  parseDueDate,
  parseGrade,
  parseStoredScores,
  parseStudentEmail,
} from "../lib/educator/validation";
import { CRITERIA, MAX_SCORE } from "../lib/grading/rubric";

const fullScores = Object.fromEntries(CRITERIA.map((criterion) => [criterion.id, 2]));

describe("roster emails", () => {
  it("normalizes valid addresses", () => {
    assert.deepEqual(parseStudentEmail("  Student@School.EDU "), { ok: true, email: "student@school.edu" });
  });

  it("rejects missing, malformed, and overlong addresses", () => {
    for (const value of ["", "   ", "no-at-sign", "a@b", "two words@school.edu", `${"x".repeat(250)}@a.co`, 42]) {
      assert.equal(parseStudentEmail(value).ok, false, String(value));
    }
  });
});

describe("assignment due dates and statuses", () => {
  it("accepts real calendar dates only", () => {
    assert.deepEqual(parseDueDate("2026-12-15"), { ok: true, date: "2026-12-15" });
    for (const value of ["", "2026-02-30", "12/15/2026", "2026-13-01", null]) {
      assert.equal(parseDueDate(value).ok, false, String(value));
    }
  });

  it("formats due dates without shifting the day", () => {
    assert.equal(formatDueDate("2026-12-01"), "Dec 1, 2026");
  });

  it("knows the three statuses", () => {
    assert.ok(isAssignmentStatus("completed"));
    assert.ok(!isAssignmentStatus("graded"));
  });

  it("checks record ids", () => {
    assert.ok(isUuid("3f2b8c1e-9a4d-4e7b-8c2a-1d5e6f7a8b9c"));
    assert.ok(!isUuid("3f2b8c1e"));
    assert.ok(!isUuid(null));
  });
});

describe("manual grades", () => {
  it("accepts a fully scored rubric and trims feedback", () => {
    const result = parseGrade({ scores: fullScores, feedback: "  Nice reflections.  " });
    assert.deepEqual(result, { ok: true, scores: fullScores, feedback: "Nice reflections." });
    assert.deepEqual(parseGrade({ scores: fullScores, feedback: "   " }), { ok: true, scores: fullScores, feedback: null });
  });

  it("requires every criterion with a 1-5 score and no unknown criteria", () => {
    const missing = { ...fullScores };
    delete missing[CRITERIA[0].id];
    assert.equal(parseGrade({ scores: missing }).ok, false);
    assert.equal(parseGrade({ scores: { ...fullScores, [CRITERIA[0].id]: 0 } }).ok, false);
    assert.equal(parseGrade({ scores: { ...fullScores, [CRITERIA[0].id]: 6 } }).ok, false);
    assert.equal(parseGrade({ scores: { ...fullScores, [CRITERIA[0].id]: 5 } }).ok, true);
    assert.equal(parseGrade({ scores: { ...fullScores, [CRITERIA[0].id]: 1.5 } }).ok, false);
    assert.equal(parseGrade({ scores: { ...fullScores, made_up: 1 } }).ok, false);
    assert.equal(parseGrade({ scores: fullScores, feedback: "x".repeat(5001) }).ok, false);
    assert.equal(parseGrade(null).ok, false);
  });

  it("totals stored scores and ignores criteria the rubric no longer has", () => {
    const stored = parseStoredScores({ ...fullScores, retired_criterion: 3 });
    assert.deepEqual(stored, fullScores);
    assert.deepEqual(gradeTotal(stored), { total: CRITERIA.length * 2, max: MAX_SCORE, complete: true });
    const partial = parseStoredScores({ [CRITERIA[0].id]: 3 });
    assert.equal(gradeTotal(partial)?.complete, false);
    assert.equal(parseStoredScores("not scores"), null);
    assert.equal(gradeTotal(null), null);
  });
});

describe("duplicated client names", () => {
  it("adds 'copy' while staying within the name limit", () => {
    assert.equal(duplicateClientName("Jacob"), "Jacob copy");
    const long = "A".repeat(MAX_CLIENT_NAME_LENGTH - 2);
    assert.equal(duplicateClientName(long), long);
  });
});
