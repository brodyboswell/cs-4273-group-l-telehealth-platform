import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AssignmentList } from "@/components/educator/AssignmentList";
import { ClassCode } from "@/components/educator/ClassCode";
import { ClassMemberList, ClassSettings } from "@/components/educator/ClassSettings";
import { LoadError, PageHeader, PageShell, PANEL, PRIMARY_BUTTON } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import { getClassDetail, listAssignments } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Class · Practice Room" };

export default async function ClassDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  const [{ classId }, { created }] = await Promise.all([params, searchParams]);
  const [result, assignments] = await Promise.all([getClassDetail(classId), listAssignments()]);
  if (result.ok && !result.data) notFound();
  const failure = !result.ok ? result : !assignments.ok ? assignments : null;
  if (failure || !result.ok || !assignments.ok)
    return (
      <PageShell>
        <PageHeader back={{ href: "/classes", label: "Classes" }} eyebrow="Class" title="Class" />
        <LoadError message={failure?.message ?? ""} setupRequired={failure?.setupRequired} />
      </PageShell>
    );

  const { details, members } = result.data!;
  const classAssignments = assignments.data.filter((assignment) => assignment.classRef?.id === details.id);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/classes", label: "Classes" }}
        eyebrow="Class"
        title={details.name}
        actions={
          details.archived ? undefined : (
            <Link href={`/assignments?class=${details.id}`} className={PRIMARY_BUTTON}>
              <Icon name="calendar" className="h-4 w-4" /> Assign a client
            </Link>
          )
        }
      />

      {details.archived && (
        <p role="status" className="mt-6 rounded-panel border border-charcoal/15 bg-white p-4 text-sm">
          This class is archived. Students can still see their grades, but no one can join, start attempts, or receive new assignments.
        </p>
      )}

      <section aria-labelledby="code-heading" className={`${PANEL} mt-6 p-5`}>
        {created && (
          <p role="status" className="mb-4 rounded-panel border border-sage/50 bg-sage/15 p-3 text-sm">
            Class created. Share this code with your students.
          </p>
        )}
        <h2 id="code-heading" className="text-sm font-semibold">Class code</h2>
        <div className="mt-3">
          <ClassCode code={details.code} large />
        </div>
        <p className="mt-3 text-sm leading-relaxed text-charcoal/70">
          {details.joiningOpen ? (
            <>
              Students log in, select <strong>Add a class</strong> on their Courses page, and enter this code.
            </>
          ) : (
            "Joining is closed, so this code doesn't add new students. Students who already joined stay in the class."
          )}
        </p>
      </section>

      <ClassMemberList classId={details.id} members={members} studentCount={details.studentCount} />

      <section aria-labelledby="class-assignments-heading" className="mt-8">
        <h2 id="class-assignments-heading" className="mb-3 text-lg font-semibold">Assignments</h2>
        <AssignmentList assignments={classAssignments} />
      </section>

      <ClassSettings details={details} />
    </PageShell>
  );
}
