import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { AccountHeader } from "@/components/account/AccountHeader";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Administration · Practice Room", robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  if (!await auth.getAdminUser()) {
    if (!await auth.getAuthenticatedUser()) redirect("/login");
    notFound();
  }
  return <div className="min-h-dvh bg-cream text-charcoal">
    <AccountHeader />
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-8 sm:py-12">
      <p className="text-xs font-semibold uppercase tracking-widest text-charcoal/60">Administration</p>
      <nav aria-label="Administration" className="mt-4 flex gap-6 border-b border-charcoal/15 pb-4 text-sm font-semibold">
        <Link href="/admin" className="hover:underline">Accounts</Link>
        <Link href="/admin/sessions" className="hover:underline">All session logs</Link>
      </nav>
      {children}
    </div>
  </div>;
}
