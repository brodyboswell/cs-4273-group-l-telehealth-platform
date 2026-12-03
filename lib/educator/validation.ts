/**
 * Shared browser/server rules for the educator workspace. Keep this module
 * free of server imports so forms can reuse the same checks.
 */
import { MAX_CLIENT_NAME_LENGTH, type VirtualClient } from "@/lib/chat/clientProfile";
import { CRITERIA, MAX_SCORE, MAX_SCORE_PER_SKILL, type Score } from "@/lib/grading/rubric";

export const TEST_STUDENT_EMAIL = "test.student@example.com";
export const MAX_STUDENT_EMAIL_LENGTH = 254;
export const MAX_FEEDBACK_LENGTH = 5000;

export const ASSIGNMENT_STATUSES = ["not_started", "in_progress", "completed"] as const;
export type AssignmentStatus = (typeof ASSIGNMENT_STATUSES)[number];
export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  completed: "Completed",
};

/** Criterion id -> score, entered by hand until automatic grading is merged. */
export type RubricScores = Record<string, Score>;

export interface SavedClient extends VirtualClient {
  id: string;
  updatedAt: string;
}

export interface RosterStudent {
  id: string;
  email: string;
  isTest: boolean;
}

export interface AssignmentStudent {
  studentId: string;
  email: string;
  isTest: boolean;
  status: AssignmentStatus;
  completedAt: string | null;
  scores: RubricScores | null;
  feedback: string | null;
  gradedAt: string | null;
}

export interface Assignment {
  id: string;
  dueDate: string;
  client: { id: string; name: string; avatar: string };
  students: AssignmentStudent[];
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return typeof value === "string" && (ASSIGNMENT_STATUSES as readonly string[]).includes(value);
}

export function parseStudentEmail(
  value: unknown,
): { ok: true; email: string } | { ok: false; message: string } {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!email) return { ok: false, message: "Enter the student's email address." };
  if (email.length > MAX_STUDENT_EMAIL_LENGTH || !EMAIL_PATTERN.test(email))
    return { ok: false, message: "Enter a valid email address, like name@school.edu." };
  return { ok: true, email };
}

/** Accepts a calendar date in YYYY-MM-DD form, as sent by a date input. */
export function parseDueDate(
  value: unknown,
): { ok: true; date: string } | { ok: false; message: string } {
  if (typeof value !== "string" || !DATE_PATTERN.test(value))
    return { ok: false, message: "Choose a due date." };
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day)
    return { ok: false, message: "Choose a valid due date." };
  return { ok: true, date: value };
}

function isScore(value: unknown): value is Score {
  return Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_SCORE_PER_SKILL;
}

/** A complete manual grade: every rubric criterion scored, optional feedback. */
export function parseGrade(
  value: unknown,
): { ok: true; scores: RubricScores; feedback: string | null } | { ok: false; message: string } {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return { ok: false, message: "Score every rubric criterion before saving." };
  const { scores, feedback } = value as Record<string, unknown>;
  if (typeof scores !== "object" || scores === null || Array.isArray(scores))
    return { ok: false, message: "Score every rubric criterion before saving." };
  const entries = scores as Record<string, unknown>;
  const known = new Set(CRITERIA.map((criterion) => criterion.id));
  if (Object.keys(entries).some((id) => !known.has(id)))
    return { ok: false, message: "This grade uses an unknown rubric criterion." };
  const parsed: RubricScores = {};
  for (const criterion of CRITERIA) {
    const score = entries[criterion.id];
    if (!isScore(score))
      return { ok: false, message: `Score "${criterion.name}" from 1 to ${MAX_SCORE_PER_SKILL}.` };
    parsed[criterion.id] = score;
  }
  if (feedback !== undefined && feedback !== null && typeof feedback !== "string")
    return { ok: false, message: "Feedback must be text." };
  const text = typeof feedback === "string" ? feedback.trim() : "";
  if (text.length > MAX_FEEDBACK_LENGTH)
    return { ok: false, message: `Keep feedback to ${MAX_FEEDBACK_LENGTH} characters or fewer.` };
  return { ok: true, scores: parsed, feedback: text || null };
}

/** Reads stored scores leniently, keeping only current criteria with valid scores. */
export function parseStoredScores(value: unknown): RubricScores | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const stored = value as Record<string, unknown>;
  const scores: RubricScores = {};
  for (const criterion of CRITERIA) {
    const score = stored[criterion.id];
    if (isScore(score)) scores[criterion.id] = score;
  }
  return Object.keys(scores).length > 0 ? scores : null;
}

export function gradeTotal(scores: RubricScores | null): { total: number; max: number; complete: boolean } | null {
  if (!scores) return null;
  const values = CRITERIA.map((criterion) => scores[criterion.id]);
  return {
    total: values.reduce<number>((sum, score) => sum + (score ?? 0), 0),
    max: MAX_SCORE,
    complete: values.every((score) => score !== undefined),
  };
}

/** Name for a duplicated client that still passes the client name rules. */
export function duplicateClientName(name: string): string {
  const copy = `${name} copy`;
  return copy.length <= MAX_CLIENT_NAME_LENGTH ? copy : name;
}

/** Formats a YYYY-MM-DD date without shifting it across time zones. */
export function formatDueDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}
