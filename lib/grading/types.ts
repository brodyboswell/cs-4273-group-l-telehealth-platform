import type { Score } from "./rubric";

/** A verbatim excerpt from one transcript entry that supports a score. */
export interface EvidenceQuote {
  /** seq of the transcript entry the quote comes from. */
  seq: number;
  quote: string;
}

export type CriterionStatus = "rated" | "not_observed";

/** The record kept for each skill (D1 to D10). */
export interface CriterionGrade {
  criterionId: string;
  name: string;
  status: CriterionStatus;
  /** 1 to 5 when rated; null when the skill was not observed. */
  score: Score | null;
  /** Short code for the planned moment, such as "D7-chess". Null when not observed. */
  moment: string | null;
  /** What the child said or did that prompted the learner's response. Null when not observed. */
  cue: string | null;
  /** Why the score was given, or why the skill was not observed. */
  rationale: string;
  evidence: EvidenceQuote[];
}

export interface GradeReport {
  status: "graded";
  sessionId: string;
  rubricVersion: string;
  /** "provider:model" that produced the grade, or "mock:offline". */
  model: string;
  gradedAt: string;
  learnerTurnCount: number;
  /** All ten skills, in rubric order. */
  criteria: CriterionGrade[];
  /** Sum of the rated scores. */
  pointsEarned: number;
  /** 5 points for each rated skill. */
  pointsPossible: number;
  ratedCount: number;
  totalSkills: number;
  /** Short, learner-facing notes, including progress on repeated tasks. */
  strengths: string[];
  nextSteps: string[];
}