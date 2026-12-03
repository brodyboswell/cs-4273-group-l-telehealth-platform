import type { Metadata } from "next";
import { AssignmentCreator } from "@/components/educator/AssignmentCreator";
import { AssignmentList } from "@/components/educator/AssignmentList";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { listAssignments, listClients, listRoster } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Assignments · Practice Room" };

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string; student?: string }>;
}) {
  const { client, student } = await searchParams;
  const [clients, roster, assignments] = await Promise.all([listClients(), listRoster(), listAssignments()]);
  const failure = !clients.ok ? clients : !roster.ok ? roster : !assignments.ok ? assignments : null;

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Assignments"
        description="Assign clients from My Clients for students to practice with, and track each student's progress."
      />
      <StudentsTabs current="/assignments" />
      {failure || !clients.ok || !roster.ok || !assignments.ok ? (
        <LoadError message={failure?.message ?? ""} setupRequired={failure?.setupRequired} />
      ) : (
        <div className="mt-6 space-y-8">
          <AssignmentCreator
            clients={clients.data.map(({ id, name }) => ({ id, name }))}
            students={roster.data}
            defaultClientId={client}
            defaultStudentId={student}
          />
          <AssignmentList assignments={assignments.data} />
        </div>
      )}
    </PageShell>
  );
}
