"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useState, type FormEvent } from "react";
import { clearGradeAction, saveGradeAction } from "@/lib/educator/actions";
import { CRITERIA, MAX_SCORE, MAX_SCORE_PER_SKILL, RUBRIC_VERSION, type Score } from "@/lib/grading/rubric";
import {
  ASSIGNMENT_STATUS_LABELS,
  countedAttempt,
  formatDueDate,
  GRADE_POLICY_LABELS,
  gradeTotal,
  MAX_FEEDBACK_LENGTH,
  studentLabel,
  type AssignmentStudent,
  type Attempt,
  type GradePolicy,
  type RosterStudent,
  type RubricScores,
} from "@/lib/educator/validation";
import { PANEL, PRIMARY_BUTTON, SECONDARY_BUTTON, SMALL_BUTTON, TestBadge } from "./ui";

export interface GradeRow extends AssignmentStudent {
  assignmentId: string;
  clientName: string;
  className: string | null;
  dueDate: string;
  maxAttempts: number;
  gradePolicy: GradePolicy;
}

function formatDateTime(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function GradeBook({
  rows,
  students,
  studentFilter,
  reviewAvailable,
}: {
  rows: GradeRow[];
  students: RosterStudent[];
  studentFilter: string;
  /** False when sessions live only in students' browsers, so there is nothing to open. */
  reviewAvailable: boolean;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState<string | null>(null);
  const visible = studentFilter ? rows.filter((row) => row.studentId === studentFilter) : rows;

  return (
    <div className="mt-6 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="grade-student" className="text-sm font-semibold">
          Student
        </label>
        <select
          id="grade-student"
          value={studentFilter}
          onChange={(event) => {
            setExpanded(null);
            router.replace(event.target.value ? `/grades?student=${event.target.value}` : "/grades");
          }}
          className="rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm outline-none focus:border-sage focus:ring-2 focus:ring-sage/30"
        >
          <option value="">All students</option>
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {studentLabel(student)}
              {student.isTest ? " (test)" : ""}
            </option>
          ))}
        </select>
        <p className="text-xs text-charcoal/60">Rubric {RUBRIC_VERSION} · draft wording pending research-team review</p>
      </div>

      <section className={`${PANEL} overflow-hidden`}>
        {visible.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-charcoal/70">
            {studentFilter ? "This student has no assignments yet." : "No assignments to grade yet. Assign a client to students first."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-cream/60 text-xs uppercase tracking-wider text-charcoal/60">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-semibold">Student</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Client</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Due</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Attempts</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Grade</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/10">
                {visible.map((row) => {
                  const key = `${row.assignmentId}:${row.studentId}`;
                  const counted = countedAttempt(row.attempts, row.gradePolicy);
                  const total = gradeTotal(counted?.scores ?? null);
                  const open = expanded === key;
                  return (
                    <Fragment key={key}>
                      <tr className={open ? "bg-sage/10" : undefined}>
                        <td className="px-5 py-3">
                          <span className="break-all">{studentLabel(row)}</span>
                          {row.isTest && <TestBadge />}
                          {row.gender && <span className="block text-xs text-charcoal/60">{row.gender}</span>}
                        </td>
                        <td className="px-3 py-3">
                          <span className="font-medium">{row.clientName}</span>
                          {row.className && <span className="block text-xs text-charcoal/60">{row.className}</span>}
                        </td>
                        <td className="px-3 py-3 text-charcoal/75">{formatDueDate(row.dueDate)}</td>
                        <td className="px-3 py-3 text-charcoal/75">{ASSIGNMENT_STATUS_LABELS[row.status]}</td>
                        <td className="px-3 py-3 tabular-nums text-charcoal/75">
                          {row.attempts.length} of {row.maxAttempts}
                        </td>
                        <td className="px-3 py-3 tabular-nums">
                          {total?.complete ? (
                            <>
                              <span className="font-semibold">
                                {total.total} / {total.max}
                              </span>
                              {row.attempts.length > 1 && counted && (
                                <span className="block text-xs text-charcoal/60">
                                  Attempt {counted.number} · {GRADE_POLICY_LABELS[row.gradePolicy].toLowerCase()}
                                </span>
                              )}
                            </>
                          ) : counted ? (
                            <span className="text-charcoal/55">Needs grading</span>
                          ) : (
                            <span className="text-charcoal/55">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setExpanded(open ? null : key)}
                            aria-expanded={open}
                            className={SMALL_BUTTON}
                          >
                            {open ? "Close" : "Attempts"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={7} className="bg-sage/5 px-5 py-5">
                            <AttemptList row={row} counted={counted} reviewAvailable={reviewAvailable} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function AttemptList({
  row,
  counted,
  reviewAvailable,
}: {
  row: GradeRow;
  counted: Attempt | null;
  reviewAvailable: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const canAdd = row.isTest && row.attempts.length < row.maxAttempts;

  function done() {
    setEditing(null);
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {row.attempts.length === 0 && (
        <p className="text-sm text-charcoal/70">
          {row.isTest
            ? "No attempts yet. The test student can't practice, so add a graded attempt to try grading."
            : "No attempts yet. Attempts appear here when the student starts the assignment from their Courses page."}
        </p>
      )}
      {row.attempts.map((attempt) => {
        const total = gradeTotal(attempt.scores);
        const open = editing === attempt.id;
        return (
          <div key={attempt.id} className="rounded-panel border border-charcoal/10 bg-white">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  Attempt {attempt.number}
                  {counted?.id === attempt.id && row.attempts.length > 1 && (
                    <span className="ml-2 rounded-full bg-sage/25 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                      Counts
                    </span>
                  )}
                </p>
                <p className="text-xs text-charcoal/60">
                  {attempt.completedAt
                    ? `Finished ${formatDateTime(attempt.completedAt)}`
                    : `Started ${formatDateTime(attempt.startedAt)} · not finished`}
                </p>
              </div>
              <p className="tabular-nums">
                {total?.complete ? (
                  <strong>
                    {total.total} / {total.max}
                  </strong>
                ) : (
                  <span className="text-charcoal/55">Not graded</span>
                )}
              </p>
              {attempt.sessionId && reviewAvailable && (
                <Link href={`/review/${attempt.sessionId}`} className={SMALL_BUTTON}>
                  View session
                </Link>
              )}
              <button
                type="button"
                onClick={() => setEditing(open ? null : attempt.id)}
                aria-expanded={open}
                className={SMALL_BUTTON}
              >
                {open ? "Close" : total ? "Edit grade" : "Grade"}
              </button>
            </div>
            {open && (
              <div className="border-t border-charcoal/10 px-4 py-4">
                <GradeEditor
                  id={attempt.id}
                  initial={attempt}
                  onSave={(input) => saveGradeAction({ attemptId: attempt.id }, input)}
                  onClear={attempt.scores ? () => clearGradeAction(attempt.id) : undefined}
                  onDone={done}
                />
              </div>
            )}
          </div>
        );
      })}
      {canAdd &&
        (editing === "new" ? (
          <div className="rounded-panel border border-charcoal/10 bg-white px-4 py-4">
            <p className="mb-3 text-sm font-semibold">Attempt {row.attempts.length + 1}</p>
            <GradeEditor
              id={`new-${row.assignmentId}-${row.studentId}`}
              initial={null}
              onSave={(input) => saveGradeAction({ assignmentId: row.assignmentId, studentId: row.studentId }, input)}
              onDone={done}
              onCancel={() => setEditing(null)}
            />
          </div>
        ) : (
          <button type="button" onClick={() => setEditing("new")} className={SMALL_BUTTON}>
            Add a graded attempt
          </button>
        ))}
    </div>
  );
}

type ActionResult = { ok: true } | { ok: false; message: string };

function GradeEditor({
  id,
  initial,
  onSave,
  onClear,
  onDone,
  onCancel,
}: {
  id: string;
  initial: Pick<Attempt, "scores" | "feedback"> | null;
  onSave: (input: { scores: Partial<RubricScores>; feedback: string }) => Promise<ActionResult>;
  onClear?: () => Promise<ActionResult>;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const [scores, setScores] = useState<Partial<RubricScores>>(initial?.scores ?? {});
  const [feedback, setFeedback] = useState(initial?.feedback ?? "");
  const [pending, setPending] = useState<"save" | "clear" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scored = CRITERIA.filter((criterion) => scores[criterion.id] !== undefined).length;
  const total = CRITERIA.reduce((sum, criterion) => sum + (scores[criterion.id] ?? 0), 0);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("save");
    setError(null);
    try {
      const result = await onSave({ scores, feedback });
      if (!result.ok) throw new Error(result.message);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Could not save this grade. Please try again.");
      setPending(null);
    }
  }

  async function clear() {
    if (!onClear || !window.confirm("Clear this grade and its feedback?")) return;
    setPending("clear");
    setError(null);
    try {
      const result = await onClear();
      if (!result.ok) throw new Error(result.message);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Could not clear this grade. Please try again.");
      setPending(null);
    }
  }

  return (
    <form onSubmit={save} aria-busy={pending !== null} className="space-y-5">
      <div className="grid gap-4 lg:grid-cols-2">
        {CRITERIA.map((criterion) => {
          const value = scores[criterion.id];
          const level = criterion.levels.find((entry) => entry.score === value);
          return (
            <fieldset key={criterion.id} className="rounded-panel border border-charcoal/10 bg-white p-4">
              <legend className="sr-only">{criterion.name}</legend>
              <p aria-hidden="true" className="font-semibold">{criterion.name}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-charcoal/65">{criterion.objective}</p>
              <div className="mt-3 flex gap-2">
                {criterion.levels.map((entry) => (
                  <label key={entry.score} className="cursor-pointer" title={entry.criterion}>
                    <input
                      type="radio"
                      name={`${id}-${criterion.id}`}
                      value={entry.score}
                      checked={value === entry.score}
                      onChange={() => setScores((current) => ({ ...current, [criterion.id]: entry.score as Score }))}
                      disabled={pending !== null}
                      className="peer sr-only"
                      aria-label={`${entry.score}: ${entry.criterion}`}
                    />
                    <span className="flex h-9 w-9 items-center justify-center rounded-full border border-charcoal/20 text-sm font-semibold tabular-nums transition hover:border-charcoal/50 peer-checked:border-charcoal peer-checked:bg-charcoal peer-checked:text-cream peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-charcoal">
                      {entry.score}
                    </span>
                  </label>
                ))}
              </div>
              <p className="mt-2 min-h-[2.5rem] text-xs leading-relaxed text-charcoal/75">
                {level ? level.criterion : `Choose a score from 1 to ${MAX_SCORE_PER_SKILL}.`}
              </p>
            </fieldset>
          );
        })}
      </div>

      <div>
        <label htmlFor={`feedback-${id}`} className="block text-sm font-semibold">
          Feedback <span className="font-normal text-charcoal/60">(optional)</span>
        </label>
        <textarea
          id={`feedback-${id}`}
          value={feedback}
          onChange={(event) => setFeedback(event.target.value)}
          maxLength={MAX_FEEDBACK_LENGTH}
          rows={3}
          disabled={pending !== null}
          placeholder="Notes for the student about what went well and what to practice next."
          className="mt-2 w-full resize-y rounded-panel border border-charcoal/20 bg-white px-3 py-2.5 text-sm leading-relaxed outline-none placeholder:text-charcoal/45 focus:border-sage focus:ring-2 focus:ring-sage/30"
        />
      </div>

      {error && (
        <p role="alert" className="rounded-panel border border-terracotta/40 bg-terracotta/10 p-3 text-sm">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <p className="mr-auto text-sm tabular-nums text-charcoal/75">
          Total <strong>{total}</strong> / {MAX_SCORE}
          {scored < CRITERIA.length && ` · ${CRITERIA.length - scored} left to score`}
        </p>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={pending !== null} className={SECONDARY_BUTTON}>
            Cancel
          </button>
        )}
        {onClear && (
          <button type="button" onClick={clear} disabled={pending !== null} className={SECONDARY_BUTTON}>
            {pending === "clear" ? "Clearing…" : "Clear grade"}
          </button>
        )}
        <button type="submit" disabled={pending !== null} className={PRIMARY_BUTTON}>
          {pending === "save" ? "Saving…" : "Save grade"}
        </button>
      </div>
    </form>
  );
}
