"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { addStudentAction, removeStudentAction } from "@/lib/educator/actions";
import { MAX_SCORE } from "@/lib/grading/rubric";
import { MAX_STUDENT_EMAIL_LENGTH, type RosterStudent } from "@/lib/educator/validation";
import { DANGER_SMALL_BUTTON, INPUT, PANEL, PRIMARY_BUTTON, SMALL_BUTTON, TestBadge } from "./ui";

export interface RosterRow extends RosterStudent {
  assigned: number;
  completed: number;
  averageScore: number | null;
}

export function RosterManager({ rows }: { rows: RosterRow[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const email = String(new FormData(form).get("email") ?? "");
    setAdding(true);
    setError(null);
    setStatus(null);
    try {
      const result = await addStudentAction(email);
      if (!result.ok) {
        setError(result.message);
        inputRef.current?.focus();
      } else {
        form.reset();
        setStatus(`Added ${email.trim().toLowerCase()}.`);
        router.refresh();
      }
    } catch {
      setError("Could not add this student. Please try again.");
    }
    setAdding(false);
  }

  async function remove(student: RosterRow) {
    const warning = student.assigned
      ? `Remove ${student.email}? Their ${student.assigned} assignment record(s) and grades will be deleted.`
      : `Remove ${student.email} from your roster?`;
    if (!window.confirm(warning)) return;
    setRemoving(student.id);
    setError(null);
    setStatus(null);
    try {
      const result = await removeStudentAction(student.id);
      if (!result.ok) setError(result.message);
      else router.refresh();
    } catch {
      setError("Could not remove this student. Please try again.");
    }
    setRemoving(null);
  }

  const realStudents = rows.filter((row) => !row.isTest).length;

  return (
    <div className="mt-6 space-y-6">
      <form onSubmit={add} noValidate className={`${PANEL} p-5`}>
        <label htmlFor="student-email" className="block text-sm font-semibold">
          Add a student by email
        </label>
        <div className="mt-2 flex flex-col gap-3 sm:flex-row">
          <input
            ref={inputRef}
            id="student-email"
            name="email"
            type="email"
            autoComplete="off"
            maxLength={MAX_STUDENT_EMAIL_LENGTH}
            placeholder="student@school.edu"
            aria-invalid={Boolean(error)}
            aria-describedby="student-email-help"
            disabled={adding}
            className={INPUT}
          />
          <button type="submit" disabled={adding} className={`${PRIMARY_BUTTON} shrink-0`}>
            <Icon name="plus" className="h-4 w-4" /> {adding ? "Adding…" : "Add student"}
          </button>
        </div>
        <p id="student-email-help" className={`mt-2 text-xs ${error ? "text-terracotta" : "text-charcoal/65"}`} role={error ? "alert" : undefined}>
          {error ?? "Students don't get an email yet. Class codes for joining will come in a later update."}
        </p>
        {status && (
          <p role="status" className="mt-2 text-xs text-charcoal">
            {status}
          </p>
        )}
      </form>

      <section className={`${PANEL} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-3">
          <h2 className="text-sm font-semibold">Roster</h2>
          <p className="text-xs text-charcoal/60">
            {realStudents} {realStudents === 1 ? "student" : "students"} + test student
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-cream/60 text-xs uppercase tracking-wider text-charcoal/60">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-semibold">Student</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Completed</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Average score</th>
                <th scope="col" className="px-5 py-2.5 text-right font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-charcoal/10">
              {rows.map((student) => (
                <tr key={student.id}>
                  <td className="px-5 py-3">
                    <span className="break-all font-medium">{student.email}</span>
                    {student.isTest && <TestBadge />}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-charcoal/80">
                    {student.assigned ? `${student.completed} of ${student.assigned}` : "No assignments"}
                  </td>
                  <td className="px-3 py-3 tabular-nums text-charcoal/80">
                    {student.averageScore === null ? "—" : `${Number(student.averageScore.toFixed(1))} / ${MAX_SCORE}`}
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <Link href={`/assignments?student=${student.id}`} className={SMALL_BUTTON}>
                        <Icon name="calendar" className="h-3.5 w-3.5" /> Assign client
                      </Link>
                      <Link href={`/grades?student=${student.id}`} className={SMALL_BUTTON}>
                        <Icon name="check" className="h-3.5 w-3.5" /> Grades
                      </Link>
                      {!student.isTest && (
                        <button
                          type="button"
                          onClick={() => remove(student)}
                          disabled={removing !== null}
                          className={DANGER_SMALL_BUTTON}
                          aria-label={`Remove ${student.email}`}
                        >
                          <Icon name="trash" className="h-3.5 w-3.5" /> {removing === student.id ? "Removing…" : "Remove"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {realStudents === 0 && (
          <p className="border-t border-charcoal/10 px-5 py-4 text-sm text-charcoal/65">
            No students yet. Add one above, or use the test student to try out assignments and grading.
          </p>
        )}
      </section>
    </div>
  );
}
