import type { Metadata } from "next";
import Link from "next/link";
import { ClassCode } from "@/components/educator/ClassCode";
import { ClassCreator } from "@/components/educator/ClassCreator";
import { LoadError, PageHeader, PageShell, PANEL, SMALL_BUTTON, StudentsTabs } from "@/components/educator/ui";
import { listClasses } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Classes · Practice Room" };

export default async function ClassesPage() {
  const classes = await listClasses();
  const active = classes.ok ? classes.data.filter((entry) => !entry.archived) : [];
  const archived = classes.ok ? classes.data.filter((entry) => entry.archived) : [];
  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Classes"
        description="Create a class and share its code. Students who enter the code join your roster and see the class's assignments and grades."
      />
      <StudentsTabs current="/classes" />
      {!classes.ok ? (
        <LoadError message={classes.message} setupRequired={classes.setupRequired} />
      ) : (
        <div className="mt-6 space-y-6">
          <ClassCreator />
          {classes.data.length === 0 ? (
            <section className={`${PANEL} px-6 py-10 text-center`}>
              <h2 className="text-lg font-semibold">No classes yet</h2>
              <p className="mx-auto mt-2 max-w-sm text-sm text-charcoal/70">
                Create your first class above to get a code for your students.
              </p>
            </section>
          ) : (
            <>
              {active.length > 0 && (
                <ul className="space-y-3" aria-label="Your classes">
                  {active.map((entry) => (
                    <li key={entry.id} className={`${PANEL} flex flex-wrap items-center gap-4 px-5 py-4`}>
                      <div className="min-w-0 flex-1">
                        <h2 className="break-words font-semibold">{entry.name}</h2>
                        <p className="mt-0.5 text-sm text-charcoal/70">
                          {entry.studentCount} {entry.studentCount === 1 ? "student" : "students"} joined ·{" "}
                          {entry.assignmentCount} {entry.assignmentCount === 1 ? "assignment" : "assignments"}
                          {!entry.joiningOpen && " · Joining closed"}
                        </p>
                      </div>
                      {entry.joiningOpen && <ClassCode code={entry.code} />}
                      <Link href={`/classes/${entry.id}`} className={SMALL_BUTTON}>
                        Open class <span aria-hidden="true">→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              {archived.length > 0 && (
                <section aria-labelledby="archived-heading">
                  <h2 id="archived-heading" className="mb-3 text-sm font-semibold text-charcoal/70">Archived</h2>
                  <ul className="space-y-2">
                    {archived.map((entry) => (
                      <li key={entry.id} className={`${PANEL} flex flex-wrap items-center gap-4 px-5 py-3 opacity-80`}>
                        <div className="min-w-0 flex-1">
                          <h3 className="break-words font-medium">{entry.name}</h3>
                          <p className="mt-0.5 text-xs text-charcoal/65">
                            {entry.studentCount} {entry.studentCount === 1 ? "student" : "students"} ·{" "}
                            {entry.assignmentCount} {entry.assignmentCount === 1 ? "assignment" : "assignments"}
                          </p>
                        </div>
                        <Link href={`/classes/${entry.id}`} className={SMALL_BUTTON}>
                          Open class <span aria-hidden="true">→</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </PageShell>
  );
}
