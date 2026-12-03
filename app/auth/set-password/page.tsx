import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { SetPasswordForm } from "@/components/auth/SetPasswordForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Set your password · Practice Room",
  robots: { index: false, follow: false },
};

export default async function SetPasswordPage() {
  if (!await auth.getAuthenticatedUser()) redirect("/login?invitation=failed");
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-sm rounded-panel border border-charcoal/15 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-charcoal">Set your password</h1>
        <p className="mt-2 text-sm text-charcoal/60">Choose a password to use when you log in to Practice Room.</p>
        <SetPasswordForm />
      </div>
    </main>
  );
}
