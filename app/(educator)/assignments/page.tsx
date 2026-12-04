import type { Metadata } from "next";
import { AssignmentCreator } from "@/components/educator/AssignmentCreator";
import { AssignmentList } from "@/components/educator/AssignmentList";
import { LoadError, PageHeader, PageShell, StudentsTabs } from "@/components/educator/ui";
import { listAssignments, listClasses, listClients, listRoster } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Assignments · Practice Room" };

export default async function AssignmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ class?: string; client?: string; student?: string }>;
}) {
  const { class: classId, client, student } = await searchParams;
  const [classes, clients, roster, assignments] = await Promise.all([
    listClasses(),
    listClients(),
    listRoster(),
    listAssignments(),
  ]);
  const failure = [classes, clients, roster, assignments].find((result) => !result.ok);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Students"
        title="Assignments"
        description="Assign clients from My Clients to the students in a class. Choose how many attempts students get and which grade counts. Status updates when a student starts and ends a session, and you can still change it by hand."
      />
      <StudentsTabs current="/assignments" />
      {failure && !failure.ok ? (
        <LoadError message={failure.message} setupRequired={failure.setupRequired} />
      ) : classes.ok && clients.ok && roster.ok && assignments.ok ? (
        <div className="mt-6 space-y-8">
          <AssignmentCreator
            classes={classes.data.filter((entry) => !entry.archived).map(({ id, name }) => ({ id, name }))}
            clients={clients.data.map(({ id, name }) => ({ id, name }))}
            students={roster.data}
            defaultClassId={classId}
            defaultClientId={client}
            defaultStudentId={student}
          />
          <AssignmentList assignments={assignments.data} />
        </div>
      ) : null}
    </PageShell>
  );
}
