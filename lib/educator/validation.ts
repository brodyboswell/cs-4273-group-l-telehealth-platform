/**
 * Shared browser/server rules for the educator workspace. Keep this module
 * free of server imports so forms can reuse the same checks.
 */
import type { PersonGender } from "@/lib/auth/profile";
import { MAX_CLIENT_NAME_LENGTH, type VirtualClient } from "@/lib/chat/clientProfile";
import { CRITERIA, MAX_SCORE, MAX_SCORE_PER_SKILL, type Score } from "@/lib/grading/rubric";

export const TEST_STUDENT_EMAIL = "test.student@example.com";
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
  /** Set by the student in their profile; null until then. */
  name: string | null;
  gender: PersonGender | null;
  isTest: boolean;
  /** True once the student has joined one of your classes with its code. */
  joined: boolean;
  classIds: string[];
}

export interface EducatorClass {
  id: string;
  name: string;
  code: string;
  joiningOpen: boolean;
  archived: boolean;
  createdAt: string;
  /** Students who joined, not counting the test student. */
  studentCount: number;
  assignmentCount: number;
}

export interface ClassMember {
  studentId: string;
  email: string;
  name: string | null;
  gender: PersonGender | null;
  isTest: boolean;
  joinedAt: string;
}

export const MAX_ATTEMPTS = 10;
export const GRADE_POLICIES = ["latest", "highest"] as const;
export type GradePolicy = (typeof GRADE_POLICIES)[number];
export const GRADE_POLICY_LABELS: Record<GradePolicy, string> = {
  latest: "Latest attempt",
  highest: "Highest grade",
};

export interface Attempt {
  id: string;
  number: number;
  /** Null for a grade entered without a practice session. */
  sessionId: string | null;
  startedAt: string;
  completedAt: string | null;
  scores: RubricScores | null;
  feedback: string | null;
  gradedAt: string | null;
}

export interface AssignmentStudent {
  studentId: string;
  email: string;
  name: string | null;
  gender: PersonGender | null;
  isTest: boolean;
  status: AssignmentStatus;
  completedAt: string | null;
  /** Ordered by attempt number. */
  attempts: Attempt[];
}

export interface Assignment {
  id: string;
  dueDate: string;
  client: { id: string; name: string; avatar: string };
  /** Null for assignments created before classes existed. */
  classRef: { id: string; name: string } | null;
  maxAttempts: number;
  gradePolicy: GradePolicy;
  students: AssignmentStudent[];
}

export function isGradePolicy(value: unknown): value is GradePolicy {
  return typeof value === "string" && (GRADE_POLICIES as readonly string[]).includes(value);
}

export function parseAttemptSettings(
  maxAttempts: unknown,
  gradePolicy: unknown,
): { ok: true; maxAttempts: number; gradePolicy: GradePolicy } | { ok: false; message: string } {
  if (!Number.isInteger(maxAttempts) || (maxAttempts as number) < 1 || (maxAttempts as number) > MAX_ATTEMPTS)
    return { ok: false, message: `Allow from 1 to ${MAX_ATTEMPTS} attempts.` };
  if (!isGradePolicy(gradePolicy)) return { ok: false, message: "Choose which grade to keep." };
  return { ok: true, maxAttempts: maxAttempts as number, gradePolicy };
}

/**
 * The attempt whose grade counts. "latest" uses the most recent finished
 * attempt, even before it is graded; "highest" uses the best fully graded
 * attempt, preferring the later one on a tie.
 */
export function countedAttempt(attempts: Attempt[], policy: GradePolicy): Attempt | null {
  const finished = attempts.filter((attempt) => attempt.completedAt !== null || attempt.scores !== null);
  if (policy === "latest") return finished[finished.length - 1] ?? null;
  let best: { attempt: Attempt; total: number } | null = null;
  for (const attempt of finished) {
    const total = gradeTotal(attempt.scores);
    if (total?.complete && (!best || total.total >= best.total)) best = { attempt, total: total.total };
  }
  return best?.attempt ?? null;
}

/** "Name (email)" when the student has set a name, otherwise the email. */
export function studentLabel(student: { name: string | null; email: string }): string {
  return student.name ? `${student.name} (${student.email})` : student.email;
}

export const MAX_CLASS_NAME_LENGTH = 80;
export const CLASS_CODE_LENGTH = 6;
// No 0/O or 1/I/L, so codes read aloud or copied from a board aren't mistyped.
export const CLASS_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const CLASS_CODE_PATTERN = new RegExp(`^[${CLASS_CODE_ALPHABET}]{${CLASS_CODE_LENGTH}}$`);

export function parseClassName(
  value: unknown,
): { ok: true; name: string } | { ok: false; message: string } {
  const name = typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
  if (!name) return { ok: false, message: "Enter a class name." };
  if (name.length > MAX_CLASS_NAME_LENGTH)
    return { ok: false, message: `Keep the class name to ${MAX_CLASS_NAME_LENGTH} characters or fewer.` };
  return { ok: true, name };
}

/** Uppercases a typed code and drops spaces and dashes; null when it can't be a class code. */
export function normalizeClassCode(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.replace(/[\s-]/g, "").toUpperCase();
  return CLASS_CODE_PATTERN.test(code) ? code : null;
}

export function generateClassCode(
  fillRandom: (bytes: Uint8Array) => void = (bytes) => crypto.getRandomValues(bytes),
): string {
  // Rejection sampling keeps every character equally likely.
  const limit = 256 - (256 % CLASS_CODE_ALPHABET.length);
  let code = "";
  const bytes = new Uint8Array(16);
  while (code.length < CLASS_CODE_LENGTH) {
    fillRandom(bytes);
    for (const byte of bytes) {
      if (byte < limit && code.length < CLASS_CODE_LENGTH)
        code += CLASS_CODE_ALPHABET[byte % CLASS_CODE_ALPHABET.length];
    }
  }
  return code;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isAssignmentStatus(value: unknown): value is AssignmentStatus {
  return typeof value === "string" && (ASSIGNMENT_STATUSES as readonly string[]).includes(value);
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
