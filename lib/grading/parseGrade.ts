import type { LlmToolDefinition } from "../chat/llm";
import type { Transcript } from "../chat/types";
import { isRecord } from "../chat/validation";
import { normalizeForMatch } from "./riskCues";
import { CRITERIA, type Score } from "./rubric";
import type { CriterionGrade, EvidenceQuote } from "./types";

/**
 * Tool schema the grader is forced to call, plus the validator for what comes
 * back. Anything that decides a score is checked strictly (skill ids, the 1-5
 * score, evidence quotes that must appear in the transcript). Presentation
 * fields (notes, long text) are trimmed instead of rejected, because
 * providers do not reliably enforce length limits in tool schemas.
 */

export const GRADE_TOOL_NAME = "submit_grade";

const MAX_EVIDENCE_PER_CRITERION = 3;
const MAX_NOTES = 3;
const MAX_RATIONALE_LENGTH = 600;
const MAX_CUE_LENGTH = 300;
const MAX_QUOTE_LENGTH = 300;
const MAX_NOTE_LENGTH = 300;
const MAX_MOMENT_SLUG_LENGTH = 30;
const MIN_NORMALIZED_QUOTE_LENGTH = 3;

export class GradeParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GradeParseError";
  }
}

export interface ParsedGrade {
  criteria: CriterionGrade[];
  strengths: string[];
  nextSteps: string[];
}

export function buildGradeTool(): LlmToolDefinition {
  return {
    name: GRADE_TOOL_NAME,
    description:
      "Submit the final scores: one entry for each of the ten skills, either rated 1 to 5 with a rationale and verbatim evidence, or not observed with the reason. Add brief feedback notes for the learner.",
    inputSchema: {
      type: "object",
      properties: {
        criteria: {
          type: "array",
          minItems: CRITERIA.length,
          maxItems: CRITERIA.length,
          description: "Exactly one entry for each skill, D1 to D10.",
          items: {
            type: "object",
            properties: {
              criterionId: {
                type: "string",
                enum: CRITERIA.map((c) => c.id),
              },
              status: {
                type: "string",
                enum: ["rated", "not_observed"],
                description:
                  "not_observed only when the cue for this skill never occurred.",
              },
              moment: {
                type: "string",
                maxLength: 40,
                description:
                  "Short code for the scored moment, such as D7-chess. Omit when not observed.",
              },
              cue: {
                type: "string",
                maxLength: MAX_CUE_LENGTH,
                description:
                  "What the child said or did that prompted the learner's response. Omit when not observed.",
              },
              score: {
                type: "integer",
                minimum: 1,
                maximum: 5,
                description: "Rubric score. Omit when not observed.",
              },
              rationale: {
                type: "string",
                maxLength: MAX_RATIONALE_LENGTH,
                description:
                  "One or two sentences on why this score fits, or why the skill was not observed.",
              },
              evidence: {
                type: "array",
                maxItems: MAX_EVIDENCE_PER_CRITERION,
                description:
                  "Verbatim excerpts from the transcript, including the learner's response. Required when rated.",
                items: {
                  type: "object",
                  properties: {
                    seq: {
                      type: "integer",
                      minimum: 1,
                      description: "The #number of the transcript entry.",
                    },
                    quote: {
                      type: "string",
                      maxLength: MAX_QUOTE_LENGTH,
                      description:
                        "Exact words copied from that entry, not paraphrased.",
                    },
                  },
                  required: ["seq", "quote"],
                  additionalProperties: false,
                },
              },
            },
            required: ["criterionId", "status", "rationale", "evidence"],
            additionalProperties: false,
          },
        },
        strengths: {
          type: "array",
          maxItems: MAX_NOTES,
          description: "Up to three things the learner did well.",
          items: { type: "string", maxLength: MAX_NOTE_LENGTH },
        },
        nextSteps: {
          type: "array",
          maxItems: MAX_NOTES,
          description: "Up to three specific things to try next time.",
          items: { type: "string", maxLength: MAX_NOTE_LENGTH },
        },
      },
      required: ["criteria", "strengths", "nextSteps"],
      additionalProperties: false,
    },
  };
}

function fail(message: string): never {
  throw new GradeParseError(message);
}

function describeValue(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return `a list of ${value.length}`;
  return typeof value;
}

/** Some providers return an array argument as a JSON string; accept that. */
function asList(value: unknown, label: string): unknown[] {
  let list = value;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      // Fall through to the error below.
    }
  }
  if (!Array.isArray(list))
    fail(`${label} must be a list (received ${describeValue(value)}).`);
  return list;
}

function requireText(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim())
    fail(`${label} must be a non-empty string.`);
  return value.trim();
}

/** Trims long text instead of rejecting it, ending with an ellipsis. */
function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/** Notes are optional extras: a missing or malformed list is not worth failing a grade. */
function parseNotes(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  let list: unknown = value;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [list];
    }
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is string => typeof item === "string" && !!item.trim())
    .slice(0, MAX_NOTES)
    .map((item) => clip(item.trim(), MAX_NOTE_LENGTH));
}

function parseMoment(raw: unknown, criterionId: string): string {
  const prefix = `${criterionId.toLowerCase()}-`;
  let slug = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (slug.startsWith(prefix)) slug = slug.slice(prefix.length);
  slug = slug
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_MOMENT_SLUG_LENGTH)
    .replace(/-+$/, "");
  return `${criterionId}-${slug || "moment"}`;
}

function parseEvidence(
  value: unknown,
  transcript: Transcript,
  label: string,
): EvidenceQuote[] {
  const items = value === undefined ? [] : asList(value, `${label} evidence`);
  return items.slice(0, MAX_EVIDENCE_PER_CRITERION).map((item, index) => {
    const where = `${label} evidence[${index}]`;
    if (!isRecord(item)) fail(`${where} must be an object.`);
    const { seq } = item;
    if (!Number.isInteger(seq)) fail(`${where} needs an integer seq.`);
    const quote = requireText(item.quote, `${where} quote`).slice(
      0,
      MAX_QUOTE_LENGTH,
    );
    // isTranscript guarantees entries[i].seq === i + 1.
    const entry = transcript.entries[(seq as number) - 1];
    if (!entry) fail(`${where} cites entry #${seq}, which does not exist.`);
    if (entry.speaker === "system")
      fail(`${where} cannot cite a system entry.`);
    const needle = normalizeForMatch(quote);
    if (
      needle.length < MIN_NORMALIZED_QUOTE_LENGTH ||
      !normalizeForMatch(entry.text).includes(needle)
    )
      fail(`${where} is not a verbatim quote from entry #${seq}.`);
    return { seq: seq as number, quote };
  });
}

/**
 * Validates the grader's tool input. Throws GradeParseError on anything that
 * could change a score. On success, criteria are returned in rubric order.
 */
export function parseGradeInput(
  value: unknown,
  transcript: Transcript,
): ParsedGrade {
  if (!isRecord(value)) fail("The grade must be an object.");

  const byId = new Map<string, CriterionGrade>();
  for (const item of asList(value.criteria, "criteria")) {
    if (!isRecord(item)) fail("Each skill grade must be an object.");
    const rubricEntry = CRITERIA.find((c) => c.id === item.criterionId);
    if (!rubricEntry) fail("A grade names an unknown skill.");
    const id = rubricEntry.id;
    if (byId.has(id)) fail(`Skill ${id} is graded more than once.`);
    if (item.status !== "rated" && item.status !== "not_observed")
      fail(`Skill ${id} needs a status of "rated" or "not_observed".`);

    const evidence = parseEvidence(item.evidence, transcript, id);
    const rationale = clip(
      requireText(item.rationale, `${id} rationale`),
      MAX_RATIONALE_LENGTH,
    );

    if (item.status === "not_observed") {
      if (item.score !== undefined && item.score !== null)
        fail(`Skill ${id} is not observed, so it cannot have a score.`);
      byId.set(id, {
        criterionId: id,
        name: rubricEntry.name,
        status: "not_observed",
        score: null,
        moment: null,
        cue: null,
        rationale,
        evidence,
      });
      continue;
    }

    const score = item.score;
    if (!Number.isInteger(score) || (score as number) < 1 || (score as number) > 5)
      fail(`Skill ${id} needs an integer score from 1 to 5.`);
    if (evidence.length === 0) fail(`Skill ${id} is rated without evidence.`);
    // The score is about the learner's response, so some evidence must come from it.
    const learnerEvidence = evidence.some((e) => {
      const speaker = transcript.entries[e.seq - 1].speaker;
      return speaker === "learner" || speaker === "activity";
    });
    if (!learnerEvidence)
      fail(`Skill ${id} cites no learner response as evidence.`);
    byId.set(id, {
      criterionId: id,
      name: rubricEntry.name,
      status: "rated",
      score: score as Score,
      moment: parseMoment(item.moment, id),
      cue: clip(requireText(item.cue, `${id} cue`), MAX_CUE_LENGTH),
      rationale,
      evidence,
    });
  }

  const criteria = CRITERIA.map((c) => {
    const grade = byId.get(c.id);
    if (!grade) fail(`Skill ${c.id} is missing.`);
    return grade;
  });

  return {
    criteria,
    strengths: parseNotes(value.strengths),
    nextSteps: parseNotes(value.nextSteps),
  };
}