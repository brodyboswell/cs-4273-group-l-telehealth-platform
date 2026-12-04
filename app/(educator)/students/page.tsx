import type { Metadata } from "next";
import { RosterManager, type RosterRow } from "@/components/educator/RosterManager";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { listAssignments, listClasses, listRoster } from "@/lib/educator/queries";
import { countedAttempt, gradeTotal } from "@/lib/educator/validation";

export const metadata: Metadata = { title: "Students · Practice Room" };

export default async function StudentsPage() {
  const [roster, assignments, classes] = await Promise.all([listRoster(), listAssignments(), listClasses()]);
  const failure = !roster.ok ? roster : !assignments.ok ? assignments : !classes.ok ? classes : null;

  let rows: RosterRow[] = [];
  if (roster.ok && assignments.ok && classes.ok) {
    const classNames = new Map(classes.data.map((entry) => [entry.id, entry.name]));
    rows = roster.data.map((student) => {
      const entries = assignments.data.flatMap((assignment) =>
        assignment.students
          .filter((entry) => entry.studentId === student.id)
          .map((entry) => ({ ...entry, counted: countedAttempt(entry.attempts, assignment.gradePolicy) })),
      );
      const totals = entries
        .map((entry) => gradeTotal(entry.counted?.scores ?? null))
        .filter((total) => total?.complete)
        .map((total) => total!.total);
      return {
        ...student,
        classNames: student.classIds.map((id) => classNames.get(id)).filter((name) => name !== undefined),
        assigned: entries.length,
        completed: entries.filter((entry) => entry.status === "completed").length,
        averageScore: totals.length ? totals.reduce((sum, value) => sum + value, 0) / totals.length : null,
      };
    });
  }

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Your students"
        description="Students join your roster by entering a class code. Assign clients for them to practice with and track their grades."
      />
      <StudentsTabs current="/students" />
      {failure ? (
        <LoadError message={failure.message} setupRequired={failure.setupRequired} />
      ) : (
        <RosterManager rows={rows} />
      )}
    </PageShell>
  );
}
