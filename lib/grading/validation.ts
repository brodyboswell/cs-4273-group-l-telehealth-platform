import { isRecord, isValidSessionId } from "@/lib/chat/validation";
import type { GradeReport } from "./types";

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

/** Validate persisted reports before rendering them or returning cached feedback. */
export function isGradeReport(value: unknown): value is GradeReport {
  if (!isRecord(value) || value.status !== "graded" || !isValidSessionId(value.sessionId) ||
      typeof value.rubricVersion !== "string" || typeof value.model !== "string" ||
      typeof value.gradedAt !== "string" || !Number.isFinite(Date.parse(value.gradedAt)) ||
      !count(value.learnerTurnCount) || !count(value.pointsEarned) || !count(value.pointsPossible) ||
      !count(value.ratedCount) || !count(value.totalSkills) ||
      !strings(value.strengths) || !strings(value.nextSteps) || !Array.isArray(value.criteria) || value.criteria.length === 0) return false;
  if (!value.criteria.every(c => isRecord(c) && typeof c.criterionId === "string" && typeof c.name === "string" &&
      typeof c.rationale === "string" && (c.moment === null || typeof c.moment === "string") &&
      (c.cue === null || typeof c.cue === "string") &&
      ((c.status === "rated" && Number.isInteger(c.score) && (c.score as number) >= 1 && (c.score as number) <= 5) ||
       (c.status === "not_observed" && c.score === null)) &&
      Array.isArray(c.evidence) && c.evidence.every(e => isRecord(e) && count(e.seq) && e.seq > 0 && typeof e.quote === "string"))) return false;
  const rated = value.criteria.filter(c => c.status === "rated");
  return new Set(value.criteria.map(c => c.criterionId)).size === value.criteria.length &&
    value.totalSkills === value.criteria.length && value.ratedCount === rated.length &&
    value.pointsPossible === rated.length * 5 && value.pointsEarned === rated.reduce((sum, c) => sum + c.score, 0);
}
