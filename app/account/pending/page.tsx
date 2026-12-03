import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { effectiveRole, LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { auth } from "@/lib/auth/server";
import { PendingAccountActions } from "@/components/auth/PendingAccountActions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Awaiting approval · Practice Room", robots: { index: false, follow: false } };

export default async function PendingAccountPage() {
  const user = await auth.getAuthenticatedUser();
  if (!user) redirect("/login");
  if (await auth.isApproved(user.id)) redirect(LOGIN_DESTINATIONS[effectiveRole(user)]);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-md rounded-panel border border-charcoal/15 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-charcoal">Awaiting instructor approval</h1>
        <p className="mt-3 text-sm text-charcoal/70">Your account is registered{user.email ? ` as ${user.email}` : ""}. Your instructor needs to approve it before you can use Practice Room.</p>
        <p className="mt-3 text-sm text-charcoal/70">Let your instructor know you’ve registered. Once approved, select “Check approval” below or log in again. No confirmation email is needed.</p>
        <PendingAccountActions />
      </div>
    </main>
  );
}
