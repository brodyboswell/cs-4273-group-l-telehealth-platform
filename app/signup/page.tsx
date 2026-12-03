import type { Metadata } from "next";
import { RegistrationForm } from "@/components/auth/RegistrationForm";

export const metadata: Metadata = { title: "Request access · Practice Room", robots: { index: false, follow: false } };

export default function SignupPage() {
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-sm rounded-panel border border-charcoal/15 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-charcoal">Create your account</h1>
        <p className="mt-2 text-sm text-charcoal/70">Register to request access. Your instructor must approve your account before you can start practicing.</p>
        {configured ? <RegistrationForm /> : <p role="alert" className="mt-6 text-sm text-terracotta">Registration is unavailable. Please contact your instructor.</p>}
      </div>
    </main>
  );
}
