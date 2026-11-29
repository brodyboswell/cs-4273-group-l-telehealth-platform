// Server-only module: calls the LLM provider. Never import from a client component.
import {
  generateClientReply,
  LlmError,
  resolveProvider,
} from "../chat/llm";
import type { Transcript } from "../chat/types";
import {
  buildGradeTool,
  GRADE_TOOL_NAME,
  GradeParseError,
  parseGradeInput,
} from "./parseGrade";
import {
  buildGraderSystemPrompt,
  buildGraderUserMessage,
  countLearnerTurns,
} from "./prompt";
import { CRITERIA, MAX_SCORE_PER_SKILL, RUBRIC_VERSION } from "./rubric";
import type { CriterionGrade, GradeReport } from "./types";

/** Sessions with fewer learner messages are too short to observe the planned moments. */
export const MIN_LEARNER_TURNS = 2;

/** Ten skills with a rationale, a cue, and quotes each need room. */
const GRADER_MAX_OUTPUT_TOKENS = 4_000;
const GRADER_ATTEMPTS = 2;

type Environment = Record<string, string | undefined>;

/** The grader may use a different (e.g. stronger) model than the virtual client. */
function graderEnvironment(env: Environment): Environment {
  return {
    ...env,
    ANTHROPIC_MODEL: env.ANTHROPIC_GRADER_MODEL || env.ANTHROPIC_MODEL,
    OPENAI_MODEL: env.OPENAI_GRADER_MODEL || env.OPENAI_MODEL,
  };
}

function notObservedForAll(reason: string): CriterionGrade[] {
  return CRITERIA.map((criterion) => ({
    criterionId: criterion.id,
    name: criterion.name,
    status: "not_observed" as const,
    score: null,
    moment: null,
    cue: null,
    rationale: reason,
    evidence: [],
  }));
}

/** Adds the points and counts the rubric asks to report: rated skills only. */
export function summarizeScores(criteria: CriterionGrade[]) {
  const rated = criteria.filter((c) => c.status === "rated");
  return {
    pointsEarned: rated.reduce((sum, c) => sum + (c.score ?? 0), 0),
    pointsPossible: rated.length * MAX_SCORE_PER_SKILL,
    ratedCount: rated.length,
    totalSkills: criteria.length,
  };
}

/**
 * Scores a practice session against the Case 1 rubric. Very short sessions,
 * and sessions with no AI provider configured, return all ten skills as "not
 * observed" (no score) instead of inventing one.
 */
export async function gradeTranscript(
  transcript: Transcript,
  env: Environment = process.env,
): Promise<GradeReport> {
  const base = {
    status: "graded" as const,
    sessionId: transcript.sessionId,
    rubricVersion: RUBRIC_VERSION,
    gradedAt: new Date().toISOString(),
    learnerTurnCount: countLearnerTurns(transcript.entries),
  };

  if (base.learnerTurnCount < MIN_LEARNER_TURNS) {
    const criteria = notObservedForAll(
      "The session was too short to observe this skill.",
    );
    return {
      ...base,
      model: "none",
      criteria,
      ...summarizeScores(criteria),
      strengths: [],
      nextSteps: [
        `Try sending at least ${MIN_LEARNER_TURNS} messages so the planned moments can be observed.`,
      ],
    };
  }

  if (resolveProvider(env) === "mock") {
    const criteria = notObservedForAll(
      "Offline placeholder. No AI provider is configured, so this skill was not scored.",
    );
    return {
      ...base,
      model: "mock:offline",
      criteria,
      ...summarizeScores(criteria),
      strengths: [],
      nextSteps: [],
    };
  }

  const tool = buildGradeTool();
  const history = [
    { role: "user" as const, content: buildGraderUserMessage(transcript) },
  ];

  for (let attempt = 1; attempt <= GRADER_ATTEMPTS; attempt++) {
    const reply = await generateClientReply(
      buildGraderSystemPrompt(),
      history,
      graderEnvironment(env),
      [tool],
      GRADE_TOOL_NAME,
      // Deterministic, and long enough for ten skills with evidence.
      { maxOutputTokens: GRADER_MAX_OUTPUT_TOKENS, temperature: 0 },
    );
    const call = reply.toolCalls.find((c) => c.name === GRADE_TOOL_NAME);
    try {
      if (!call) throw new GradeParseError("The grader did not submit a grade.");
      const parsed = parseGradeInput(call.input, transcript);
      return {
        ...base,
        model: reply.model,
        criteria: parsed.criteria,
        ...summarizeScores(parsed.criteria),
        strengths: parsed.strengths,
        nextSteps: parsed.nextSteps,
      };
    } catch (error) {
      if (!(error instanceof GradeParseError)) throw error;
      // Log the reason only; never the transcript or the model's raw output.
      console.error(`[grading] invalid grade (attempt ${attempt}):`, error.message);
    }
  }
  throw new LlmError(
    "Feedback could not be generated for this session. Please try again.",
    502,
  );
}