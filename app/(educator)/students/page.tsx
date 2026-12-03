import type { Metadata } from "next";
import { RosterManager, type RosterRow } from "@/components/educator/RosterManager";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { listAssignments, listRoster } from "@/lib/educator/queries";
import { gradeTotal } from "@/lib/educator/validation";

export const metadata: Metadata = { title: "Students · Practice Room" };

export default async function StudentsPage() {
  const [roster, assignments] = await Promise.all([listRoster(), listAssignments()]);
  const failure = !roster.ok ? roster : !assignments.ok ? assignments : null;

  let rows: RosterRow[] = [];
  if (roster.ok && assignments.ok) {
    rows = roster.data.map((student) => {
      const entries = assignments.data.flatMap((assignment) =>
        assignment.students.filter((entry) => entry.studentId === student.id),
      );
      const totals = entries
        .map((entry) => gradeTotal(entry.scores))
        .filter((total) => total?.complete)
        .map((total) => total!.total);
      return {
        ...student,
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
        description="Add students by email, assign clients for them to practice with, and track their grades."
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
