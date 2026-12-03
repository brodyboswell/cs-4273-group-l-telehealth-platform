import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { RegistrationForm } from "@/components/auth/RegistrationForm";
import { ROLE_THEME } from "@/components/auth/roleTheme";
import { Icon } from "@/components/ui/Icon";
import { parseLoginRole } from "@/lib/auth/authTypes";

export const metadata: Metadata = { title: "Request access · Practice Room", robots: { index: false, follow: false } };

const CHOICES = [
  { role: "educator", label: "I'm an educator", hint: "Create clients and run sessions" },
  { role: "student", label: "I'm a student", hint: "Join your class with a code" },
] as const;

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  // The shared registration link has no role, so new users choose one first.
  const role = parseLoginRole((await searchParams).role);
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return (
    <AuthCard
      role={role}
      heading={role === "student" ? "Create a student account" : role === "educator" ? "Create an educator account" : "Create your account"}
      description="Register to request access. Your instructor must approve your account before you can start practicing."
    >
      {!configured ? (
        <p role="alert" className="mt-6 text-sm text-terracotta">Registration is unavailable. Please contact your instructor.</p>
      ) : role ? (
        <RegistrationForm role={role} />
      ) : (
        <div className="mt-6 space-y-3">
          {CHOICES.map((choice) => (
            <Link
              key={choice.role}
              href={`/signup?role=${choice.role}`}
              className={`group flex items-center gap-4 rounded-panel border border-charcoal/15 bg-white p-4 transition focus-visible:outline focus-visible:outline-2 ${ROLE_THEME[choice.role].choice}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-charcoal ${ROLE_THEME[choice.role].badge}`}>
                <Icon name={ROLE_THEME[choice.role].icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-charcoal">{choice.label}</span>
                <span className="block text-xs text-charcoal/60">{choice.hint}</span>
              </span>
              <span aria-hidden="true" className="text-charcoal/40 transition group-hover:translate-x-0.5 group-hover:text-charcoal">
                →
              </span>
            </Link>
          ))}
          <p className="pt-2 text-center text-sm text-charcoal/60">
            Already registered?{" "}
            <Link href="/login" className="font-semibold text-charcoal underline">Log in</Link>
          </p>
        </div>
      )}
    </AuthCard>
  );
}
