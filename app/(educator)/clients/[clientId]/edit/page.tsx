import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditClientForm } from "@/components/educator/EditClientForm";
import { BackLink, LoadError, PageShell } from "@/components/educator/ui";
import { getClient } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Edit client · Practice Room" };

export default async function EditClientPage({ params }: { params: Promise<{ clientId: string }> }) {
  const { clientId } = await params;
  const result = await getClient(clientId);
  if (result.ok && !result.data) notFound();
  return (
    <PageShell>
      <div className="mx-auto max-w-2xl">
        <BackLink href="/clients" label="My Clients" />
        {result.ok && result.data ? (
          <EditClientForm client={result.data} />
        ) : (
          !result.ok && <LoadError message={result.message} setupRequired={result.setupRequired} />
        )}
      </div>
    </PageShell>
  );
}
