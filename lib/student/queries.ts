import { parseVirtualClient, type VirtualClient } from "@/lib/chat/clientProfile";
import { ATTEMPT_COLUMNS, parseAttempts } from "@/lib/educator/queries";
import {
  isAssignmentStatus,
  isGradePolicy,
  isUuid,
  type AssignmentStatus,
  type Attempt,
  type GradePolicy,
} from "@/lib/educator/validation";
import { isMissingSchema, STUDENT_NOT_ALLOWED, studentContext, studentDbFailure, type StudentFailure } from "./server";

type Result<T> = { ok: true; data: T } | StudentFailure;

export interface StudentClass {
  id: string;
  name: string;
  instructorName: string | null;
  joinedAt: string;
  archived: boolean;
  assignmentCount: number;
  completedCount: number;
}

export interface StudentAssignment {
  id: string;
  dueDate: string;
  client: VirtualClient;
  status: AssignmentStatus;
  completedAt: string | null;
  maxAttempts: number;
  gradePolicy: GradePolicy;
  /** The student's own attempts, ordered by attempt number. */
  attempts: Attempt[];
}

/** An unfinished assignment, for the "Due soon" summary on the Courses page. */
export interface UpcomingAssignment {
  id: string;
  classId: string;
  className: string;
  clientName: string;
  dueDate: string;
}

function rows(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter((row) => typeof row === "object" && row !== null);
  return typeof value === "object" && value !== null ? [value as Record<string, unknown>] : [];
}

/** Each assignment embeds only the student's own progress row, because of row-level security. */
function progress(assignment: Record<string, unknown>): Record<string, unknown> | null {
  return rows(assignment.assignment_students)[0] ?? null;
}

function toStudentClass(row: Record<string, unknown>, statuses: AssignmentStatus[]): StudentClass {
  return {
    id: String(row.id),
    name: String(row.name),
    instructorName: typeof row.instructor_name === "string" ? row.instructor_name : null,
    joinedAt: String(rows(row.class_members)[0]?.joined_at ?? ""),
    archived: typeof row.archived_at === "string",
    assignmentCount: statuses.length,
    completedCount: statuses.filter((status) => status === "completed").length,
  };
}

export async function listMyClasses(): Promise<Result<{ classes: StudentClass[]; upcoming: UpcomingAssignment[] }>> {
  const context = await studentContext();
  if (!context) return STUDENT_NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .select(
      "id, name, instructor_name, archived_at, class_members(joined_at), assignments(id, due_date, client:educator_clients(name), assignment_students(status))",
    );
  if (isMissingSchema(error)) return { ok: true, data: { classes: [], upcoming: [] } };
  if (error) return studentDbFailure(error, "Could not load your classes. Please try again.");

  const classes: StudentClass[] = [];
  const upcoming: UpcomingAssignment[] = [];
  for (const row of data ?? []) {
    if (!isUuid(row.id) || typeof row.name !== "string") continue;
    const statuses: AssignmentStatus[] = [];
    for (const assignment of rows(row.assignments)) {
      const status = progress(assignment)?.status;
      if (!isAssignmentStatus(status)) continue;
      statuses.push(status);
      if (status !== "completed" && !row.archived_at && isUuid(assignment.id) && typeof assignment.due_date === "string")
        upcoming.push({
          id: assignment.id,
          classId: row.id,
          className: row.name,
          clientName: String(rows(assignment.client)[0]?.name ?? "Client"),
          dueDate: assignment.due_date,
        });
    }
    classes.push(toStudentClass(row, statuses));
  }
  classes.sort((a, b) => Number(a.archived) - Number(b.archived) || b.joinedAt.localeCompare(a.joinedAt));
  upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  return { ok: true, data: { classes, upcoming } };
}

export async function getMyClass(
  classId: string,
): Promise<Result<{ details: StudentClass; assignments: StudentAssignment[] } | null>> {
  if (!isUuid(classId)) return { ok: true, data: null };
  const context = await studentContext();
  if (!context) return STUDENT_NOT_ALLOWED;
  const { data, error } = await context.supabase
    .from("classes")
    .select(
      `id, name, instructor_name, archived_at, class_members(joined_at), assignments(id, due_date, max_attempts, grade_policy, client:educator_clients(name, gender, age, scenario, avatar), assignment_students(status, completed_at), assignment_attempts(${ATTEMPT_COLUMNS}))`,
    )
    .eq("id", classId)
    .maybeSingle();
  if (isMissingSchema(error)) return { ok: true, data: null };
  if (error) return studentDbFailure(error, "Could not load this class. Please try again.");
  if (!data || !isUuid(data.id) || typeof data.name !== "string") return { ok: true, data: null };

  const assignments: StudentAssignment[] = [];
  for (const row of rows(data.assignments)) {
    const entry = progress(row);
    const client = parseVirtualClient(rows(row.client)[0]);
    if (!isUuid(row.id) || typeof row.due_date !== "string" || !entry || !client) continue;
    if (!isAssignmentStatus(entry.status)) continue;
    assignments.push({
      id: row.id,
      dueDate: row.due_date,
      client,
      status: entry.status,
      completedAt: typeof entry.completed_at === "string" ? entry.completed_at : null,
      maxAttempts: Number.isInteger(row.max_attempts) ? Number(row.max_attempts) : 1,
      gradePolicy: isGradePolicy(row.grade_policy) ? row.grade_policy : "latest",
      attempts: [...parseAttempts(row.assignment_attempts).values()].flat().sort((a, b) => a.number - b.number),
    });
  }
  assignments.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    ok: true,
    data: { details: toStudentClass(data, assignments.map((assignment) => assignment.status)), assignments },
  };
}
