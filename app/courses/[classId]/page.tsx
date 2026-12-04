import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader, PageShell, PANEL } from "@/components/educator/ui";
import { AssignmentCard } from "@/components/student/AssignmentCard";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import { countedAttempt, gradeTotal } from "@/lib/educator/validation";
import { MAX_SCORE } from "@/lib/grading/rubric";
import { getMyClass } from "@/lib/student/queries";

export const metadata: Metadata = { title: "Class · Practice Room" };

export default async function CoursePage({ params }: { params: Promise<{ classId: string }> }) {
  const { classId } = await params;
  const result = await getMyClass(classId);
  if (result.ok && !result.data) notFound();

  if (!result.ok)
    return (
      <PageShell>
        <PageHeader back={{ href: "/courses", label: "Courses" }} eyebrow="Class" title="Class unavailable" />
        <p role="alert" className="mt-6 rounded-panel border border-terracotta/40 bg-terracotta/10 p-5 text-sm">
          {result.message}
        </p>
      </PageShell>
    );

  const { details, assignments } = result.data!;
  const toDo = assignments.filter((assignment) => assignment.status !== "completed");
  const done = assignments.filter((assignment) => assignment.status === "completed");
  const graded = assignments
    .map((assignment) => gradeTotal(countedAttempt(assignment.attempts, assignment.gradePolicy)?.scores ?? null))
    .filter((total) => total?.complete)
    .map((total) => total!.total);
  const average = graded.length ? graded.reduce((sum, value) => sum + value, 0) / graded.length : null;
  const historyAvailable = !usesBrowserSessions();

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/courses", label: "Courses" }}
        eyebrow="Class"
        title={details.name}
        description={details.instructorName ? `Taught by ${details.instructorName}` : undefined}
      />

      {details.archived && (
        <p role="status" className="mt-6 rounded-panel border border-charcoal/15 bg-white p-4 text-sm">
          Your educator archived this class. Your grades and sessions are still here, but no new attempts can be started.
        </p>
      )}

      <dl className="mt-6 grid grid-cols-3 gap-3">
        {[
          { label: "To do", value: String(toDo.length) },
          { label: "Completed", value: String(done.length) },
          { label: "Average grade", value: average === null ? "—" : `${Number(average.toFixed(1))} / ${MAX_SCORE}` },
        ].map((stat) => (
          <div key={stat.label} className="rounded-panel border border-charcoal/10 bg-white/60 px-4 py-3">
            <dt className="text-xs font-semibold uppercase tracking-wider text-charcoal/60">{stat.label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{stat.value}</dd>
          </div>
        ))}
      </dl>

      {assignments.length === 0 ? (
        <section className={`${PANEL} mt-8 px-6 py-10 text-center`}>
          <h2 className="text-lg font-semibold">No assignments yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-charcoal/70">
            When your educator assigns a practice session in this class, it will appear here.
          </p>
        </section>
      ) : (
        <>
          {toDo.length > 0 && (
            <section aria-labelledby="todo-heading" className="mt-8">
              <h2 id="todo-heading" className="text-lg font-semibold">To do</h2>
              <ul className="mt-3 space-y-4">
                {toDo.map((assignment) => (
                  <li key={assignment.id}>
                    <AssignmentCard assignment={assignment} archived={details.archived} historyAvailable={historyAvailable} />
                  </li>
                ))}
              </ul>
            </section>
          )}
          {done.length > 0 && (
            <section aria-labelledby="done-heading" className="mt-8">
              <h2 id="done-heading" className="text-lg font-semibold">Completed</h2>
              <ul className="mt-3 space-y-4">
                {done.map((assignment) => (
                  <li key={assignment.id}>
                    <AssignmentCard assignment={assignment} archived={details.archived} historyAvailable={historyAvailable} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </PageShell>
  );
}
