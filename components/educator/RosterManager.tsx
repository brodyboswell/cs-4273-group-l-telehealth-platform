"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { removeStudentAction } from "@/lib/educator/actions";
import { MAX_SCORE } from "@/lib/grading/rubric";
import { studentLabel, type RosterStudent } from "@/lib/educator/validation";
import { DANGER_SMALL_BUTTON, PANEL, SMALL_BUTTON, TestBadge } from "./ui";

export interface RosterRow extends RosterStudent {
  classNames: string[];
  assigned: number;
  completed: number;
  averageScore: number | null;
}

export function RosterManager({ rows }: { rows: RosterRow[] }) {
  const router = useRouter();
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(student: RosterRow) {
    const label = studentLabel(student);
    const warning = student.assigned
      ? `Remove ${label} from all of your classes? Their ${student.assigned} assignment record(s), attempts, and grades will be deleted. They can rejoin with a class code.`
      : `Remove ${label} from all of your classes? They can rejoin with a class code.`;
    if (!window.confirm(warning)) return;
    setRemoving(student.id);
    setError(null);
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
      {error && (
        <p role="alert" className="rounded-lg bg-terracotta/10 px-4 py-3 text-sm text-terracotta">
          {error}
        </p>
      )}

      <section className={`${PANEL} overflow-hidden`}>
        <div className="flex items-center justify-between border-b border-charcoal/10 px-5 py-3">
          <h2 className="text-sm font-semibold">Roster</h2>
          <p className="text-xs text-charcoal/60">
            {realStudents} {realStudents === 1 ? "student" : "students"} + test student
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-cream/60 text-xs uppercase tracking-wider text-charcoal/60">
              <tr>
                <th scope="col" className="px-5 py-2.5 font-semibold">Student</th>
                <th scope="col" className="px-3 py-2.5 font-semibold">Classes</th>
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
                    <span className="font-medium">{student.name ?? <span className="break-all">{student.email}</span>}</span>
                    {student.isTest && <TestBadge />}
                    {(student.name || student.gender) && (
                      <span className="block break-all text-xs text-charcoal/60">
                        {[student.name && student.email, student.gender].filter(Boolean).join(" · ")}
                      </span>
                    )}
                    {!student.isTest && !student.joined && (
                      <span className="mt-0.5 block text-xs text-charcoal/60">Hasn&apos;t joined with a class code yet</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-charcoal/80">
                    {student.classNames.length ? student.classNames.join(", ") : "—"}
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
                          aria-label={`Remove ${studentLabel(student)}`}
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
            No students yet. Share a class code from the Classes tab, or use the test student to try out assignments and grading.
          </p>
        )}
      </section>
    </div>
  );
}
