import { isPersonGender } from "@/lib/auth/profile";
import { parseVirtualClient } from "@/lib/chat/clientProfile";
import { isValidSessionId } from "@/lib/chat/validation";
import { dbFailure, educatorContext, NOT_ALLOWED, type Failure } from "./server";
import {
  isAssignmentStatus,
  isGradePolicy,
  isUuid,
  parseStoredScores,
  TEST_STUDENT_EMAIL,
  type Assignment,
  type Attempt,
  type AssignmentStudent,
  type ClassMember,
  type EducatorClass,
  type RosterStudent,
  type SavedClient,
} from "./validation";

type Result<T> = { ok: true; data: T } | Failure;

const CLIENT_COLUMNS = "id, name, gender, age, scenario, avatar, updated_at";

function toSavedClient(row: Record<string, unknown>): SavedClient | null {
  const client = parseVirtualClient({
    name: row.name,
    gender: row.gender,
    age: row.age,
    scenario: row.scenario,
    avatar: row.avatar,
  });
  if (!client || !isUuid(row.id)) return null;
  return { ...client, id: row.id, updatedAt: String(row.updated_at ?? "") };
}

export async function listClients(): Promise<Result<SavedClient[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("educator_clients")
    .select(CLIENT_COLUMNS)
    .order("updated_at", { ascending: false });
  if (error) return dbFailure(error, "Could not load My Clients. Please try again.");
  return { ok: true, data: (data ?? []).map(toSavedClient).filter((client) => client !== null) };
}

export async function getClient(id: string): Promise<Result<SavedClient | null>> {
  if (!isUuid(id)) return { ok: true, data: null };
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("educator_clients")
    .select(CLIENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) return dbFailure(error, "Could not load this client. Please try again.");
  return { ok: true, data: data ? toSavedClient(data) : null };
}

/** Adds the educator's test student if it's missing and returns its roster id. */
export async function ensureTestStudent(
  context: NonNullable<Awaited<ReturnType<typeof educatorContext>>>,
): Promise<{ ok: true; id: string } | Failure> {
  const fallback = "Could not load your students. Please try again.";
  const { error: seedError } = await context.supabase
    .from("roster_students")
    .upsert(
      { educator_id: context.userId, email: TEST_STUDENT_EMAIL, is_test: true },
      { onConflict: "educator_id,email", ignoreDuplicates: true },
    );
  if (seedError) return dbFailure(seedError, fallback);
  const { data, error } = await context.supabase
    .from("roster_students")
    .select("id")
    .eq("educator_id", context.userId)
    .eq("is_test", true)
    .limit(1)
    .maybeSingle();
  if (error) return dbFailure(error, fallback);
  if (!data || !isUuid(data.id)) return { ok: false, message: fallback };
  return { ok: true, id: data.id };
}

/** Every roster starts with one test student the educator can practice workflows on. */
export async function listRoster(): Promise<Result<RosterStudent[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const seeded = await ensureTestStudent(context);
  if (!seeded.ok) return seeded;
  const { data, error } = await context.supabase
    .from("roster_students")
    .select("id, email, student_name, student_gender, is_test, user_id, class_members(class_id)")
    .eq("educator_id", context.userId)
    .order("is_test", { ascending: false })
    .order("email");
  if (error) return dbFailure(error, "Could not load your students. Please try again.");
  return {
    ok: true,
    data: (data ?? [])
      .filter((row) => isUuid(row.id) && typeof row.email === "string")
      .map((row) => ({
        id: row.id,
        email: row.email,
        name: nameOf(row.student_name),
        gender: isPersonGender(row.student_gender) ? row.student_gender : null,
        isTest: row.is_test === true,
        joined: typeof row.user_id === "string",
        classIds: ((row.class_members ?? []) as Record<string, unknown>[])
          .map((member) => member.class_id)
          .filter(isUuid),
      })),
  };
}

function one(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value;
  return typeof row === "object" && row !== null ? (row as Record<string, unknown>) : null;
}

function nameOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const CLASS_COLUMNS = "id, name, code, joining_open, archived_at, created_at, assignments(count)";

function toEducatorClass(row: Record<string, unknown>): EducatorClass | null {
  if (!isUuid(row.id) || typeof row.name !== "string" || typeof row.code !== "string") return null;
  const members = Array.isArray(row.class_members) ? (row.class_members as Record<string, unknown>[]) : [];
  return {
    id: row.id,
    name: row.name,
    code: row.code,
    joiningOpen: row.joining_open !== false,
    archived: typeof row.archived_at === "string",
    createdAt: String(row.created_at ?? ""),
    studentCount: members.filter((member) => one(member.student)?.is_test === false).length,
    assignmentCount: Number(one(row.assignments)?.count ?? 0),
  };
}

export async function listClasses(): Promise<Result<EducatorClass[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .select(`${CLASS_COLUMNS}, class_members(student:roster_students(is_test))`)
    .eq("educator_id", context.userId)
    .order("created_at", { ascending: false });
  if (error) return dbFailure(error, "Could not load your classes. Please try again.");
  return { ok: true, data: (data ?? []).map(toEducatorClass).filter((entry) => entry !== null) };
}

export async function getClassDetail(
  id: string,
): Promise<Result<{ details: EducatorClass; members: ClassMember[] } | null>> {
  if (!isUuid(id)) return { ok: true, data: null };
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .select(`${CLASS_COLUMNS}, class_members(joined_at, student:roster_students(id, email, student_name, student_gender, is_test))`)
    .eq("id", id)
    .eq("educator_id", context.userId)
    .maybeSingle();
  if (error) return dbFailure(error, "Could not load this class. Please try again.");
  const details = data ? toEducatorClass(data) : null;
  if (!data || !details) return { ok: true, data: null };
  const members: ClassMember[] = [];
  for (const entry of (data.class_members ?? []) as Record<string, unknown>[]) {
    const student = one(entry.student);
    if (!student || !isUuid(student.id)) continue;
    members.push({
      studentId: student.id,
      email: String(student.email),
      name: nameOf(student.student_name),
      gender: isPersonGender(student.student_gender) ? student.student_gender : null,
      isTest: student.is_test === true,
      joinedAt: String(entry.joined_at ?? ""),
    });
  }
  members.sort((a, b) => Number(b.isTest) - Number(a.isTest) || a.email.localeCompare(b.email));
  return { ok: true, data: { details, members } };
}

export const ATTEMPT_COLUMNS =
  "id, student_id, attempt_number, session_id, started_at, completed_at, scores, feedback, graded_at";

/** Attempts grouped by roster student, each list ordered by attempt number. */
export function parseAttempts(value: unknown): Map<string, Attempt[]> {
  const byStudent = new Map<string, Attempt[]>();
  for (const row of Array.isArray(value) ? (value as Record<string, unknown>[]) : []) {
    if (!isUuid(row.id) || !isUuid(row.student_id) || !Number.isInteger(row.attempt_number)) continue;
    const attempt: Attempt = {
      id: row.id,
      number: Number(row.attempt_number),
      sessionId: isValidSessionId(row.session_id) ? row.session_id : null,
      startedAt: String(row.started_at ?? ""),
      completedAt: typeof row.completed_at === "string" ? row.completed_at : null,
      scores: parseStoredScores(row.scores),
      feedback: typeof row.feedback === "string" ? row.feedback : null,
      gradedAt: typeof row.graded_at === "string" ? row.graded_at : null,
    };
    byStudent.set(row.student_id, [...(byStudent.get(row.student_id) ?? []), attempt]);
  }
  for (const list of byStudent.values()) list.sort((a, b) => a.number - b.number);
  return byStudent;
}

export async function listAssignments(): Promise<Result<Assignment[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignments")
    .select(
      `id, due_date, max_attempts, grade_policy, client:educator_clients(id, name, avatar), class:classes(id, name), assignment_students(student_id, status, completed_at, student:roster_students(email, student_name, student_gender, is_test)), assignment_attempts(${ATTEMPT_COLUMNS})`,
    )
    .order("due_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return dbFailure(error, "Could not load assignments. Please try again.");

  const assignments: Assignment[] = [];
  for (const row of data ?? []) {
    const client = one(row.client);
    const classRow = one(row.class);
    if (!isUuid(row.id) || typeof row.due_date !== "string" || !client) continue;
    const attempts = parseAttempts(row.assignment_attempts);
    const students: AssignmentStudent[] = [];
    for (const entry of (row.assignment_students ?? []) as Record<string, unknown>[]) {
      const student = one(entry.student);
      if (!isUuid(entry.student_id) || !student || !isAssignmentStatus(entry.status)) continue;
      students.push({
        studentId: entry.student_id,
        email: String(student.email),
        name: nameOf(student.student_name),
        gender: isPersonGender(student.student_gender) ? student.student_gender : null,
        isTest: student.is_test === true,
        status: entry.status,
        completedAt: typeof entry.completed_at === "string" ? entry.completed_at : null,
        attempts: attempts.get(entry.student_id) ?? [],
      });
    }
    students.sort((a, b) => Number(b.isTest) - Number(a.isTest) || a.email.localeCompare(b.email));
    assignments.push({
      id: row.id,
      dueDate: row.due_date,
      client: { id: String(client.id), name: String(client.name), avatar: String(client.avatar) },
      classRef: classRow && isUuid(classRow.id) ? { id: classRow.id, name: String(classRow.name) } : null,
      maxAttempts: Number.isInteger(row.max_attempts) ? Number(row.max_attempts) : 1,
      gradePolicy: isGradePolicy(row.grade_policy) ? row.grade_policy : "latest",
      students,
    });
  }
  return { ok: true, data: assignments };
}

export async function dashboardCounts(): Promise<
  Result<{ classes: number; clients: number; students: number; assignments: number }>
> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const count = (table: string) =>
    context.supabase.from(table).select("*", { count: "exact", head: true });
  // The server runs on UTC, which is ahead of US time zones, so yesterday's UTC
  // date keeps an assignment open through the end of its local due date.
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const [classes, clients, students, assignments] = await Promise.all([
    count("classes"),
    count("educator_clients"),
    count("roster_students"),
    count("assignments").gte("due_date", yesterday),
  ]);
  const failed = [classes, clients, students, assignments].find((result) => result.error);
  if (failed) return dbFailure(failed.error, "Could not load your dashboard. Please try again.", failed.status);
  return {
    ok: true,
    data: {
      classes: classes.count ?? 0,
      clients: clients.count ?? 0,
      students: students.count ?? 0,
      assignments: assignments.count ?? 0,
    },
  };
}
