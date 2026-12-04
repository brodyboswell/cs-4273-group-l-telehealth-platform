import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, PageShell, PANEL } from "@/components/educator/ui";
import { DueSoon } from "@/components/student/DueSoon";
import { JoinClassPanel } from "@/components/student/JoinClassPanel";
import { StartSessionButton } from "@/components/student/StartSessionButton";
import { Icon } from "@/components/ui/Icon";
import { DEFAULT_PERSONA } from "@/lib/chat/persona";
import { listMyClasses } from "@/lib/student/queries";

export const metadata: Metadata = { title: "Courses · Practice Room" };

export default async function CoursesPage() {
  const result = await listMyClasses();
  return (
    <PageShell>
      <PageHeader
        eyebrow="Student"
        title="Your courses"
        description="Open a class to see your assigned practice sessions, due dates, and grades."
      />
      {result.ok && <DueSoon upcoming={result.data.upcoming} />}
      <JoinClassPanel />
      {!result.ok ? (
        <p role="alert" className="mt-6 rounded-panel border border-terracotta/40 bg-terracotta/10 p-5 text-sm">
          {result.message}
        </p>
      ) : result.data.classes.length === 0 ? (
        <section className={`${PANEL} mt-6 px-6 py-10 text-center`}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-sage/35">
            <Icon name="graduation" className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No classes yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm text-charcoal/70">
            Ask your educator for a class code, then select <strong>Add a class</strong> and enter it.
          </p>
        </section>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2" aria-label="Your classes">
          {result.data.classes.map((course) => {
            const remaining = course.assignmentCount - course.completedCount;
            return (
              <li key={course.id}>
                <Link
                  href={`/courses/${course.id}`}
                  className={`group flex h-full flex-col rounded-panel border border-charcoal/15 bg-white p-5 shadow-sm transition hover:border-charcoal/30 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal ${course.archived ? "opacity-75" : ""}`}
                >
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="break-words text-lg font-semibold">{course.name}</span>
                    {course.archived && (
                      <span className="rounded-full bg-charcoal/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
                        Archived
                      </span>
                    )}
                  </span>
                  {course.instructorName && (
                    <span className="mt-1 text-sm text-charcoal/70">{course.instructorName}</span>
                  )}
                  <span className="mt-4 flex-1 text-sm text-charcoal/75">
                    {course.assignmentCount === 0
                      ? "No assignments yet"
                      : remaining === 0
                        ? `All ${course.assignmentCount} assignments completed`
                        : `${remaining} of ${course.assignmentCount} ${course.assignmentCount === 1 ? "assignment" : "assignments"} to do`}
                  </span>
                  <span className="mt-4 inline-flex items-center gap-2 text-sm font-semibold">
                    Open class
                    <span aria-hidden="true" className="transition group-hover:translate-x-0.5">→</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <section aria-labelledby="free-practice-heading" className={`${PANEL} mt-8 flex flex-wrap items-center gap-4 p-5`}>
        <div className="min-w-0 flex-1">
          <h2 id="free-practice-heading" className="font-semibold">Free practice</h2>
          <p className="mt-1 text-sm text-charcoal/70">
            Practice with {DEFAULT_PERSONA.name} anytime. Free practice isn&apos;t part of any class and isn&apos;t
            graded. You can find it later in Session logs.
          </p>
        </div>
        <StartSessionButton request={{ practice: true, name: "Free practice" }} label="Start free practice" secondary />
      </section>
    </PageShell>
  );
}
