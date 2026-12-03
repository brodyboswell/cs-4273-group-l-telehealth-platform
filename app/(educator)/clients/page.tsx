import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ClientCardActions } from "@/components/educator/ClientCardActions";
import { LoadError, PageHeader, PageShell, PANEL, PRIMARY_BUTTON } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import { listClients } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "My Clients · Practice Room" };

export default async function ClientsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const { saved } = await searchParams;
  const result = await listClients();
  const savedClient = result.ok ? result.data.find((client) => client.id === saved) : undefined;

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Educator workspace"
        title="My Clients"
        description="Virtual clients you've created. Test them yourself, refine them, and assign them to students."
        actions={
          <Link href="/sessions/new" className={PRIMARY_BUTTON}>
            <Icon name="plus" className="h-4 w-4" /> Create a client
          </Link>
        }
      />

      {savedClient && (
        <p role="status" className="mt-6 rounded-panel border border-sage/50 bg-sage/15 px-4 py-3 text-sm">
          Saved <strong>{savedClient.name}</strong> to My Clients.
        </p>
      )}

      {!result.ok ? (
        <LoadError message={result.message} setupRequired={result.setupRequired} />
      ) : result.data.length === 0 ? (
        <section className={`${PANEL} mt-8 px-6 py-12 text-center`}>
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage/25">
            <Icon name="person" className="h-6 w-6" />
          </span>
          <h2 className="mt-4 text-lg font-semibold">No saved clients yet</h2>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-charcoal/70">
            Create a practice session to build your first virtual client, then save it here.
          </p>
          <Link href="/sessions/new" className={`${PRIMARY_BUTTON} mt-6`}>
            Create a practice session <span aria-hidden="true">→</span>
          </Link>
        </section>
      ) : (
        <ul className="mt-8 grid gap-4 md:grid-cols-2">
          {result.data.map((client) => (
            <li key={client.id} className={`${PANEL} flex flex-col p-5`}>
              <div className="flex items-start gap-4">
                <Image
                  src={client.avatar}
                  alt=""
                  width={56}
                  height={56}
                  className="h-14 w-14 shrink-0 rounded-full border border-charcoal/15 bg-cream"
                />
                <div className="min-w-0 flex-1">
                  <h2 className="break-words text-lg font-semibold">{client.name}</h2>
                  <p className="text-sm text-charcoal/65">
                    Age {client.age}
                    {client.gender !== "Prefer not to say" && ` · ${client.gender}`}
                  </p>
                </div>
              </div>
              <p className="mt-3 line-clamp-3 flex-1 break-words text-sm leading-relaxed text-charcoal/80">
                {client.scenario}
              </p>
              <ClientCardActions clientId={client.id} clientName={client.name} />
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  );
}
