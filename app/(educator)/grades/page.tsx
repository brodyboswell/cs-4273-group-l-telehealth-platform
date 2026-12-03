import type { Metadata } from "next";
import { GradeBook, type GradeRow } from "@/components/educator/GradeBook";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { listAssignments, listRoster } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Grades · Practice Room" };

export default async function GradesPage({
  searchParams,
}: {
  searchParams: Promise<{ student?: string }>;
}) {
  const { student } = await searchParams;
  const [roster, assignments] = await Promise.all([listRoster(), listAssignments()]);
  const failure = !roster.ok ? roster : !assignments.ok ? assignments : null;

  const rows: GradeRow[] =
    assignments.ok
      ? assignments.data.flatMap((assignment) =>
          assignment.students.map((entry) => ({
            ...entry,
            assignmentId: assignment.id,
            clientName: assignment.client.name,
            dueDate: assignment.dueDate,
          })),
        )
      : [];

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Grades"
        description="Score each assignment against the session rubric. Automatic grading will be added in a later update; for now, grades are entered by hand."
      />
      <StudentsTabs current="/grades" />
      {failure || !roster.ok ? (
        <LoadError message={failure?.message ?? ""} setupRequired={failure?.setupRequired} />
      ) : (
        <GradeBook
          rows={rows}
          students={roster.data}
          studentFilter={roster.data.some((entry) => entry.id === student) ? student! : ""}
        />
      )}
    </PageShell>
  );
}
