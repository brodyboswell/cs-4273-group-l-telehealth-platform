"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState, type FormEvent } from "react";
import { clearGradeAction, saveGradeAction } from "@/lib/educator/actions";
import { CRITERIA, MAX_SCORE_PER_SKILL, RUBRIC_VERSION, type Score } from "@/lib/grading/rubric";
import {
  ASSIGNMENT_STATUS_LABELS,
  formatDueDate,
  gradeTotal,
  MAX_FEEDBACK_LENGTH,
  type AssignmentStudent,
  type RosterStudent,
  type RubricScores,
} from "@/lib/educator/validation";
import { PANEL, PRIMARY_BUTTON, SECONDARY_BUTTON, SMALL_BUTTON, TestBadge } from "./ui";

export interface GradeRow extends AssignmentStudent {
  assignmentId: string;
  clientName: string;
  dueDate: string;
}

export function GradeBook({
  rows,
  students,
  studentFilter,
}: {
  rows: GradeRow[];
  students: RosterStudent[];
  studentFilter: string;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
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
            setEditing(null);
            router.replace(event.target.value ? `/grades?student=${event.target.value}` : "/grades");
          }}
          className="rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm outline-none focus:border-sage focus:ring-2 focus:ring-sage/30"
        >
          <option value="">All students</option>
          {students.map((student) => (
            <option key={student.id} value={student.id}>
              {student.email}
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
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="bg-cream/60 text-xs uppercase tracking-wider text-charcoal/60">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-semibold">Student</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Client</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Due</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Status</th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">Score</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/10">
                {visible.map((row) => {
                  const key = `${row.assignmentId}:${row.studentId}`;
                  const total = gradeTotal(row.scores);
                  const open = editing === key;
                  return (
                    <Fragment key={key}>
                      <tr className={open ? "bg-sage/10" : undefined}>
                        <td className="px-5 py-3">
                          <span className="break-all">{row.email}</span>
                          {row.isTest && <TestBadge />}
                        </td>
                        <td className="px-3 py-3 font-medium">{row.clientName}</td>
                        <td className="px-3 py-3 text-charcoal/75">{formatDueDate(row.dueDate)}</td>
                        <td className="px-3 py-3 text-charcoal/75">{ASSIGNMENT_STATUS_LABELS[row.status]}</td>
                        <td className="px-3 py-3 tabular-nums">
                          {total?.complete ? (
                            <span className="font-semibold">
                              {total.total} / {total.max}
                            </span>
                          ) : (
                            <span className="text-charcoal/55">Not graded</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditing(open ? null : key)}
                            aria-expanded={open}
                            className={SMALL_BUTTON}
                          >
                            {open ? "Close" : total ? "Edit grade" : "Grade"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr>
                          <td colSpan={6} className="bg-sage/5 px-5 py-5">
                            <GradeEditor
                              row={row}
                              onDone={() => {
                                setEditing(null);
                                router.refresh();
                              }}
                            />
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

function GradeEditor({ row, onDone }: { row: GradeRow; onDone: () => void }) {
  const [scores, setScores] = useState<Partial<RubricScores>>(row.scores ?? {});
  const [feedback, setFeedback] = useState(row.feedback ?? "");
  const [pending, setPending] = useState<"save" | "clear" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const scored = CRITERIA.filter((criterion) => scores[criterion.id] !== undefined).length;
  const total = CRITERIA.reduce((sum, criterion) => sum + (scores[criterion.id] ?? 0), 0);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("save");
    setError(null);
    try {
      const result = await saveGradeAction(row.assignmentId, row.studentId, { scores, feedback });
      if (!result.ok) throw new Error(result.message);
      onDone();
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Could not save this grade. Please try again.");
      setPending(null);
    }
  }

  async function clear() {
    if (!window.confirm("Clear this grade and its feedback?")) return;
    setPending("clear");
    setError(null);
    try {
      const result = await clearGradeAction(row.assignmentId, row.studentId);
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
                      name={criterion.id}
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
        <label htmlFor={`feedback-${row.assignmentId}-${row.studentId}`} className="block text-sm font-semibold">
          Feedback <span className="font-normal text-charcoal/60">(optional)</span>
        </label>
        <textarea
          id={`feedback-${row.assignmentId}-${row.studentId}`}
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
          Total <strong>{total}</strong> / {CRITERIA.length * 3}
          {scored < CRITERIA.length && ` · ${CRITERIA.length - scored} left to score`}
        </p>
        {row.scores && (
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
