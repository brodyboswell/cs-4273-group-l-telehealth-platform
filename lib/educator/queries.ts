import { parseVirtualClient } from "@/lib/chat/clientProfile";
import { dbFailure, educatorContext, NOT_ALLOWED, type Failure } from "./server";
import {
  isAssignmentStatus,
  isUuid,
  parseStoredScores,
  TEST_STUDENT_EMAIL,
  type Assignment,
  type AssignmentStudent,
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

/** Every roster starts with one test student the educator can practice workflows on. */
export async function listRoster(): Promise<Result<RosterStudent[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { error: seedError } = await context.supabase
    .from("roster_students")
    .upsert(
      { educator_id: context.userId, email: TEST_STUDENT_EMAIL, is_test: true },
      { onConflict: "educator_id,email", ignoreDuplicates: true },
    );
  if (seedError) return dbFailure(seedError, "Could not load your students. Please try again.");
  const { data, error } = await context.supabase
    .from("roster_students")
    .select("id, email, is_test")
    .order("is_test", { ascending: false })
    .order("email");
  if (error) return dbFailure(error, "Could not load your students. Please try again.");
  return {
    ok: true,
    data: (data ?? [])
      .filter((row) => isUuid(row.id) && typeof row.email === "string")
      .map((row) => ({ id: row.id, email: row.email, isTest: row.is_test === true })),
  };
}

function one(value: unknown): Record<string, unknown> | null {
  const row = Array.isArray(value) ? value[0] : value;
  return typeof row === "object" && row !== null ? (row as Record<string, unknown>) : null;
}

export async function listAssignments(): Promise<Result<Assignment[]>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("assignments")
    .select(
      "id, due_date, client:educator_clients(id, name, avatar), assignment_students(student_id, status, completed_at, scores, feedback, graded_at, student:roster_students(email, is_test))",
    )
    .order("due_date", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return dbFailure(error, "Could not load assignments. Please try again.");

  const assignments: Assignment[] = [];
  for (const row of data ?? []) {
    const client = one(row.client);
    if (!isUuid(row.id) || typeof row.due_date !== "string" || !client) continue;
    const students: AssignmentStudent[] = [];
    for (const entry of (row.assignment_students ?? []) as Record<string, unknown>[]) {
      const student = one(entry.student);
      if (!isUuid(entry.student_id) || !student || !isAssignmentStatus(entry.status)) continue;
      students.push({
        studentId: entry.student_id,
        email: String(student.email),
        isTest: student.is_test === true,
        status: entry.status,
        completedAt: typeof entry.completed_at === "string" ? entry.completed_at : null,
        scores: parseStoredScores(entry.scores),
        feedback: typeof entry.feedback === "string" ? entry.feedback : null,
        gradedAt: typeof entry.graded_at === "string" ? entry.graded_at : null,
      });
    }
    students.sort((a, b) => Number(b.isTest) - Number(a.isTest) || a.email.localeCompare(b.email));
    assignments.push({
      id: row.id,
      dueDate: row.due_date,
      client: { id: String(client.id), name: String(client.name), avatar: String(client.avatar) },
      students,
    });
  }
  return { ok: true, data: assignments };
}

export async function dashboardCounts(): Promise<Result<{ clients: number; students: number; assignments: number }>> {
  const context = await educatorContext();
  if (!context) return NOT_ALLOWED;
  const count = (table: string) =>
    context.supabase.from(table).select("*", { count: "exact", head: true });
  const [clients, students, assignments] = await Promise.all([
    count("educator_clients"),
    count("roster_students"),
    count("assignments"),
  ]);
  const failed = [clients, students, assignments].find((result) => result.error);
  if (failed) return dbFailure(failed.error, "Could not load your dashboard. Please try again.", failed.status);
  return {
    ok: true,
    data: {
      clients: clients.count ?? 0,
      students: students.count ?? 0,
      assignments: assignments.count ?? 0,
    },
  };
}
