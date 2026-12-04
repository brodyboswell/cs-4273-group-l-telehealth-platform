import type { Metadata } from "next";
import Link from "next/link";
import { LoadError, PageHeader, PageShell } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import { dashboardCounts } from "@/lib/educator/queries";

export const metadata: Metadata = { title: "Dashboard · Practice Room" };

const CHOICES = [
  {
    href: "/sessions/new",
    icon: "pen",
    title: "Create a practice session",
    description: "Build a virtual client and scenario, then test it yourself before saving it to My Clients.",
    badge: "bg-sage/35",
  },
  {
    href: "/classes",
    icon: "graduation",
    title: "Classes and students",
    description: "Create a class and share its code, assign clients, track due dates, and enter grades.",
    badge: "bg-terracotta/25",
  },
] as const;

export default async function DashboardPage() {
  const counts = await dashboardCounts();
  const stats = counts.ok
    ? [
        { href: "/clients", label: "My Clients", value: counts.data.clients },
        { href: "/classes", label: "Classes", value: counts.data.classes },
        { href: "/students", label: "Students", value: counts.data.students },
        { href: "/assignments", label: "Open assignments", value: counts.data.assignments },
      ]
    : [];

  return (
    <PageShell>
      <PageHeader
        eyebrow="Educator dashboard"
        title="Welcome back"
        description="Create practice scenarios for your students, or check in on their progress."
      />

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {CHOICES.map((choice) => (
          <Link
            key={choice.href}
            href={choice.href}
            className="group flex flex-col rounded-panel border border-charcoal/15 bg-white p-6 shadow-sm transition hover:border-charcoal/30 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal"
          >
            <span className={`flex h-12 w-12 items-center justify-center rounded-full text-charcoal ${choice.badge}`}>
              <Icon name={choice.icon} className="h-6 w-6" />
            </span>
            <span className="mt-5 text-xl font-semibold">{choice.title}</span>
            <span className="mt-2 flex-1 text-sm leading-relaxed text-charcoal/70">{choice.description}</span>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold">
              {choice.href === "/classes" ? "Open classes" : "Get started"}
              <span aria-hidden="true" className="transition group-hover:translate-x-0.5">→</span>
            </span>
          </Link>
        ))}
      </div>

      {counts.ok ? (
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map((stat) => (
            <Link
              key={stat.href}
              href={stat.href}
              className="rounded-panel border border-charcoal/10 bg-white/60 px-4 py-3 transition hover:bg-white"
            >
              <span className="block text-xs font-semibold uppercase tracking-wider text-charcoal/60">{stat.label}</span>
              <span className="mt-1 block text-2xl font-semibold tabular-nums">{stat.value}</span>
            </Link>
          ))}
        </div>
      ) : (
        <LoadError message={counts.message} setupRequired={counts.setupRequired} />
      )}
    </PageShell>
  );
}
