import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_CLIENT_NAME_LENGTH } from "../lib/chat/clientProfile";
import {
  countedAttempt,
  duplicateClientName,
  formatDueDate,
  gradeTotal,
  isAssignmentStatus,
  isUuid,
  parseAttemptSettings,
  parseDueDate,
  parseGrade,
  parseStoredScores,
  studentLabel,
  type Attempt,
  type RubricScores,
} from "../lib/educator/validation";
import { CRITERIA, MAX_SCORE, type Score } from "../lib/grading/rubric";

const fullScores = Object.fromEntries(CRITERIA.map((criterion) => [criterion.id, 2]));

const allScores = (score: Score): RubricScores => Object.fromEntries(CRITERIA.map((criterion) => [criterion.id, score]));

function attempt(number: number, values: Partial<Attempt> = {}): Attempt {
  return {
    id: `attempt-${number}`,
    number,
    sessionId: null,
    startedAt: "2026-12-01T10:00:00Z",
    completedAt: "2026-12-01T10:30:00Z",
    scores: null,
    feedback: null,
    gradedAt: null,
    ...values,
  };
}

describe("assignment attempts", () => {
  it("accepts 1 to 10 attempts and a known grade policy", () => {
    assert.deepEqual(parseAttemptSettings(3, "highest"), { ok: true, maxAttempts: 3, gradePolicy: "highest" });
    for (const [count, policy] of [[0, "latest"], [11, "latest"], [2.5, "latest"], ["2", "latest"], [2, "best"], [2, null]]) {
      assert.equal(parseAttemptSettings(count, policy).ok, false, `${count} ${policy}`);
    }
  });

  it("counts the latest finished attempt, even before it is graded", () => {
    const attempts = [
      attempt(1, { scores: allScores(2) }),
      attempt(2),
      attempt(3, { completedAt: null }),
    ];
    assert.equal(countedAttempt(attempts, "latest")?.number, 2);
  });

  it("counts the highest fully graded attempt, preferring the later one on a tie", () => {
    const partial: RubricScores = { [CRITERIA[0].id]: 5 };
    const attempts = [
      attempt(1, { scores: allScores(2) }),
      attempt(2, { scores: allScores(1) }),
      attempt(3, { scores: allScores(2) }),
      attempt(4, { scores: partial }),
      attempt(5),
    ];
    assert.equal(countedAttempt(attempts, "highest")?.number, 3);
    assert.equal(countedAttempt([attempt(1), attempt(2, { completedAt: null })], "highest"), null);
    assert.equal(countedAttempt([], "latest"), null);
  });

  it("labels students by name when they have set one", () => {
    assert.equal(studentLabel({ name: "Ana Diaz", email: "ana@school.edu" }), "Ana Diaz (ana@school.edu)");
    assert.equal(studentLabel({ name: null, email: "ana@school.edu" }), "ana@school.edu");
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
