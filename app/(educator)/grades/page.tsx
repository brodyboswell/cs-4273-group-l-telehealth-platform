import type { Metadata } from "next";
import { GradeBook, type GradeRow } from "@/components/educator/GradeBook";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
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
            className: assignment.classRef?.name ?? null,
            dueDate: assignment.dueDate,
            maxAttempts: assignment.maxAttempts,
            gradePolicy: assignment.gradePolicy,
          })),
        )
      : [];

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Grades"
        description="Open a student's attempts to read their session and score it against the rubric. When an assignment allows several attempts, its setting decides which grade counts. Grades are entered by hand for now."
      />
      <StudentsTabs current="/grades" />
      {failure || !roster.ok ? (
        <LoadError message={failure?.message ?? ""} setupRequired={failure?.setupRequired} />
      ) : (
        <GradeBook
          rows={rows}
          students={roster.data}
          studentFilter={roster.data.some((entry) => entry.id === student) ? student! : ""}
          reviewAvailable={!usesBrowserSessions()}
        />
      )}
    </PageShell>
  );
}
