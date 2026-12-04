"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import {
  deleteAssignmentAction,
  updateAssignmentStatusAction,
  updateAttemptSettingsAction,
} from "@/lib/educator/actions";
import {
  ASSIGNMENT_STATUS_LABELS,
  ASSIGNMENT_STATUSES,
  countedAttempt,
  formatDueDate,
  GRADE_POLICIES,
  GRADE_POLICY_LABELS,
  gradeTotal,
  MAX_ATTEMPTS,
  studentLabel,
  type Assignment,
  type GradePolicy,
} from "@/lib/educator/validation";
import { DANGER_SMALL_BUTTON, PANEL, SMALL_BUTTON, TestBadge } from "./ui";

/** Today's local date, read after mount so server and browser markup match. */
export function useLocalToday(): string | null {
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const now = new Date();
    setToday(
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
    );
  }, []);
  return today;
}

export function AssignmentList({ assignments }: { assignments: Assignment[] }) {
  const router = useRouter();
  const today = useLocalToday();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ id: string; message: string } | null>(null);

  async function changeStatus(assignmentId: string, studentId: string, status: string) {
    const key = `${assignmentId}:${studentId}`;
    setBusy(key);
    setError(null);
    try {
      const result = await updateAssignmentStatusAction(assignmentId, studentId, status);
      if (!result.ok) setError({ id: assignmentId, message: result.message });
      else router.refresh();
    } catch {
      setError({ id: assignmentId, message: "Could not update this status. Please try again." });
    }
    setBusy(null);
  }

  async function remove(assignment: Assignment) {
    if (!window.confirm(`Delete the ${assignment.client.name} assignment? Its statuses and grades will be deleted.`)) return;
    setBusy(assignment.id);
    setError(null);
    try {
      const result = await deleteAssignmentAction(assignment.id);
      if (!result.ok) setError({ id: assignment.id, message: result.message });
      else router.refresh();
    } catch {
      setError({ id: assignment.id, message: "Could not delete this assignment. Please try again." });
    }
    setBusy(null);
  }

  if (assignments.length === 0)
    return (
      <section className={`${PANEL} px-6 py-10 text-center`}>
        <h2 className="text-lg font-semibold">No assignments yet</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm text-charcoal/70">
          Assignments you create will appear here with each student&apos;s status.
        </p>
      </section>
    );

  return (
    <section aria-label="Current assignments" className="space-y-4">
      {assignments.map((assignment) => {
        const completed = assignment.students.filter((student) => student.status === "completed").length;
        const pastDue = today !== null && assignment.dueDate < today;
        return (
          <article key={assignment.id} className={`${PANEL} overflow-hidden`}>
            <header className="flex flex-wrap items-center gap-4 border-b border-charcoal/10 px-5 py-4">
              <Image
                src={assignment.client.avatar}
                alt=""
                width={44}
                height={44}
                className="h-11 w-11 shrink-0 rounded-full border border-charcoal/15 bg-cream"
              />
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-semibold">{assignment.client.name}</h2>
                {assignment.classRef && (
                  <p className="mt-0.5 text-sm text-charcoal/70">
                    <Link
                      href={`/classes/${assignment.classRef.id}`}
                      className="underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal"
                    >
                      {assignment.classRef.name}
                    </Link>
                  </p>
                )}
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-charcoal/70">
                  <Icon name="calendar" className="h-3.5 w-3.5" />
                  Due {formatDueDate(assignment.dueDate)}
                  {pastDue && completed < assignment.students.length && (
                    <span className="rounded-full bg-terracotta/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal">
                      Past due
                    </span>
                  )}
                </p>
                <AttemptSettings assignment={assignment} disabled={busy !== null} />
              </div>
              <p className="text-sm tabular-nums text-charcoal/70">
                {completed} of {assignment.students.length} completed
              </p>
              <button
                type="button"
                onClick={() => remove(assignment)}
                disabled={busy !== null}
                className={DANGER_SMALL_BUTTON}
                aria-label={`Delete the ${assignment.client.name} assignment`}
              >
                <Icon name="trash" className="h-3.5 w-3.5" /> Delete
              </button>
            </header>
            <ul className="divide-y divide-charcoal/10">
              {assignment.students.map((student) => {
                const key = `${assignment.id}:${student.studentId}`;
                const total = gradeTotal(countedAttempt(student.attempts, assignment.gradePolicy)?.scores ?? null);
                const late = pastDue && student.status !== "completed";
                return (
                  <li key={student.studentId} className="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 break-all">
                      {studentLabel(student)}
                      {student.isTest && <TestBadge />}
                    </span>
                    {late && <span className="text-xs font-semibold text-terracotta">Overdue</span>}
                    <span className="text-xs tabular-nums text-charcoal/60">
                      {student.attempts.length} of {assignment.maxAttempts} {assignment.maxAttempts === 1 ? "attempt" : "attempts"}
                    </span>
                    <label className="sr-only" htmlFor={`status-${key}`}>
                      Status for {studentLabel(student)}
                    </label>
                    <select
                      id={`status-${key}`}
                      value={student.status}
                      disabled={busy !== null}
                      onChange={(event) => changeStatus(assignment.id, student.studentId, event.target.value)}
                      className="rounded-panel border border-charcoal/20 bg-white px-2 py-1.5 text-sm outline-none focus:border-sage focus:ring-2 focus:ring-sage/30 disabled:opacity-60"
                    >
                      {ASSIGNMENT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {ASSIGNMENT_STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                    <Link
                      href={`/grades?student=${student.studentId}`}
                      className="w-24 text-right text-xs font-medium tabular-nums underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal"
                    >
                      {total?.complete ? `${total.total} / ${total.max}` : "Grade"}
                    </Link>
                  </li>
                );
              })}
            </ul>
            {error?.id === assignment.id && (
              <p role="alert" className="border-t border-charcoal/10 px-5 py-2 text-xs text-terracotta">
                {error.message}
              </p>
            )}
          </article>
        );
      })}
    </section>
  );
}

function AttemptSettings({ assignment, disabled }: { assignment: Assignment; disabled: boolean }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [maxAttempts, setMaxAttempts] = useState(assignment.maxAttempts);
  const [gradePolicy, setGradePolicy] = useState<GradePolicy>(assignment.gradePolicy);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mostUsed = Math.max(0, ...assignment.students.map((student) => student.attempts.length));

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await updateAttemptSettingsAction(assignment.id, maxAttempts, gradePolicy);
      if (!result.ok) setError(result.message);
      else {
        setEditing(false);
        router.refresh();
      }
    } catch {
      setError("Could not update the attempt settings. Please try again.");
    }
    setSaving(false);
  }

  const summary = `${assignment.maxAttempts} ${assignment.maxAttempts === 1 ? "attempt" : "attempts"} · keeps the ${GRADE_POLICY_LABELS[assignment.gradePolicy].toLowerCase()}`;
  if (!editing)
    return (
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-charcoal/70">
        {summary}
        <button
          type="button"
          onClick={() => setEditing(true)}
          disabled={disabled}
          className="text-xs font-medium underline decoration-charcoal/30 underline-offset-4 hover:decoration-charcoal disabled:opacity-60"
        >
          Change
        </button>
      </p>
    );

  const selectClass =
    "rounded-panel border border-charcoal/20 bg-white px-2 py-1 text-sm outline-none focus:border-sage focus:ring-2 focus:ring-sage/30 disabled:opacity-60";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
      <label htmlFor={`attempts-${assignment.id}`} className="text-charcoal/70">Attempts</label>
      <select
        id={`attempts-${assignment.id}`}
        value={maxAttempts}
        disabled={saving}
        onChange={(event) => setMaxAttempts(Number(event.target.value))}
        className={selectClass}
      >
        {Array.from({ length: MAX_ATTEMPTS }, (_, index) => index + 1).map((count) => (
          <option key={count} value={count}>{count}</option>
        ))}
      </select>
      <label htmlFor={`policy-${assignment.id}`} className="text-charcoal/70">Keep</label>
      <select
        id={`policy-${assignment.id}`}
        value={gradePolicy}
        disabled={saving}
        onChange={(event) => setGradePolicy(event.target.value as GradePolicy)}
        className={selectClass}
      >
        {GRADE_POLICIES.map((policy) => (
          <option key={policy} value={policy}>{GRADE_POLICY_LABELS[policy]}</option>
        ))}
      </select>
      <button type="button" onClick={save} disabled={saving} className={SMALL_BUTTON}>
        {saving ? "Saving…" : "Save"}
      </button>
      <button
        type="button"
        onClick={() => {
          setEditing(false);
          setMaxAttempts(assignment.maxAttempts);
          setGradePolicy(assignment.gradePolicy);
          setError(null);
        }}
        disabled={saving}
        className="text-xs font-medium underline decoration-charcoal/30 underline-offset-4"
      >
        Cancel
      </button>
      {maxAttempts < mostUsed && (
        <p className="w-full text-xs text-charcoal/65">
          Some students have already used {mostUsed} attempts. They keep those attempts but can&apos;t start another.
        </p>
      )}
      {error && <p role="alert" className="w-full text-xs text-terracotta">{error}</p>}
    </div>
  );
}
