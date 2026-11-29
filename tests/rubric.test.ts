import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CRITERIA,
  MAX_SCORE,
  MAX_SCORE_PER_SKILL,
  RISK_CUES,
  RUBRIC_VERSION,
  SCORE_SCALE,
} from "../lib/grading/rubric";

describe("Case 1 rubric (v3.1)", () => {
  it("has a version string", () => {
    assert.equal(RUBRIC_VERSION, "case1-v3.1");
  });

  it("defines the ten skills D1 to D10 in order", () => {
    assert.deepEqual(
      CRITERIA.map((c) => c.id),
      Array.from({ length: 10 }, (_, i) => `D${i + 1}`),
    );
    for (const criterion of CRITERIA) {
      assert.ok(criterion.name.trim().length > 0, criterion.id);
      assert.ok(criterion.cue.trim().length > 0, criterion.id);
      assert.ok(criterion.plannedMoment.trim().length > 0, criterion.id);
      assert.ok(criterion.objective.trim().length > 0, criterion.id);
    }
  });

  it("defines scores 1 to 5 with two examples each for every skill", () => {
    for (const criterion of CRITERIA) {
      assert.deepEqual(
        criterion.levels.map((l) => l.score),
        [1, 2, 3, 4, 5],
        criterion.id,
      );
      for (const level of criterion.levels) {
        assert.ok(level.criterion.trim().length > 0, criterion.id);
        assert.equal(level.examples.length, 2);
        for (const example of level.examples)
          assert.ok(example.trim().length > 0, criterion.id);
      }
    }
  });

  it("describes each score in general terms", () => {
    assert.deepEqual(Object.keys(SCORE_SCALE), ["1", "2", "3", "4", "5"]);
  });

  it("scores out of 50 when all ten skills are rated", () => {
    assert.equal(MAX_SCORE_PER_SKILL, 5);
    assert.equal(MAX_SCORE, 50);
  });

  it("has no scripted risk cues", () => {
    assert.deepEqual(RISK_CUES, []);
  });
});
