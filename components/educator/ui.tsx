import Link from "next/link";
import type { ReactNode } from "react";

export const PRIMARY_BUTTON =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream transition hover:bg-charcoal/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:cursor-wait disabled:opacity-70";
export const SECONDARY_BUTTON =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-panel border border-charcoal/20 bg-white px-4 py-2 text-sm font-semibold text-charcoal transition hover:bg-sage/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-charcoal disabled:opacity-60";
export const SMALL_BUTTON =
  "inline-flex items-center gap-1.5 rounded-panel border border-charcoal/15 bg-white px-2.5 py-1.5 text-xs font-semibold text-charcoal transition hover:bg-sage/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-charcoal disabled:opacity-60";
export const DANGER_SMALL_BUTTON =
  "inline-flex items-center gap-1.5 rounded-panel border border-transparent px-2.5 py-1.5 text-xs font-semibold text-terracotta transition hover:border-terracotta/30 hover:bg-terracotta/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-terracotta disabled:opacity-60";
export const INPUT =
  "w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2.5 text-sm text-charcoal outline-none placeholder:text-charcoal/45 focus:border-sage focus:ring-2 focus:ring-sage/30 disabled:opacity-60 aria-[invalid=true]:border-terracotta";
export const PANEL = "rounded-panel border border-charcoal/15 bg-white shadow-sm";

export function PageShell({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-12">{children}</main>;
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-charcoal/70 underline-offset-4 transition hover:text-charcoal hover:underline focus-visible:underline focus-visible:outline-none"
    >
      <span aria-hidden="true">←</span> {label}
    </Link>
  );
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  back,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  back?: { href: string; label: string };
}) {
  return (
    <>
      {back && <BackLink {...back} />}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.16em] text-charcoal/60">{eyebrow}</p>
          <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
          {description && <p className="mt-2 max-w-xl text-sm leading-relaxed text-charcoal/70">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </>
  );
}

export function LoadError({ message, setupRequired }: { message: string; setupRequired?: boolean }) {
  return (
    <div role="alert" className="mt-8 rounded-panel border border-terracotta/40 bg-terracotta/10 p-5 text-sm leading-relaxed">
      {setupRequired ? (
        <>
          <p className="font-semibold">Finish setting up the database</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Open your project in the Supabase dashboard and choose SQL Editor.</li>
            <li>
              Paste the contents of{" "}
              <code className="rounded bg-white/70 px-1">supabase/migrations/20261201000000_educator_workspace.sql</code>{" "}
              into a new query and run it.
            </li>
            <li>
              Do the same with{" "}
              <code className="rounded bg-white/70 px-1">supabase/migrations/20261204000000_classes.sql</code>.
            </li>
            <li>Reload this page.</li>
          </ol>
        </>
      ) : (
        <p>{message}</p>
      )}
    </div>
  );
}

const STUDENT_TABS = [
  { href: "/classes", label: "Classes" },
  { href: "/students", label: "Roster" },
  { href: "/assignments", label: "Assignments" },
  { href: "/grades", label: "Grades" },
] as const;

export function StudentsTabs({ current }: { current: (typeof STUDENT_TABS)[number]["href"] }) {
  return (
    <nav aria-label="Students" className="mt-6 flex gap-1 border-b border-charcoal/15">
      {STUDENT_TABS.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.href === current ? "page" : undefined}
          className="-mb-px border-b-2 border-transparent px-4 py-2.5 text-sm font-medium text-charcoal/65 transition hover:text-charcoal aria-[current=page]:border-charcoal aria-[current=page]:font-semibold aria-[current=page]:text-charcoal"
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function TestBadge() {
  return (
    <span className="ml-2 rounded-full bg-sage/25 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-charcoal">
      Test
    </span>
  );
}
