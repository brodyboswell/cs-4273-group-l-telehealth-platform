import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";
import { ROLE_THEME } from "@/components/auth/roleTheme";
import { Icon } from "@/components/ui/Icon";
import { parseLoginRole, type LoginRole } from "@/lib/auth/authTypes";

export const metadata: Metadata = {
  title: "Log in · Practice Room",
};

const ROLE_COPY: Record<LoginRole, { heading: string; description: string; choice: string; choiceHint: string }> = {
  educator: {
    heading: "Educator log in",
    description: "Log in to create a client and start a practice session.",
    choice: "I'm an educator",
    choiceHint: "Create clients and run sessions",
  },
  student: {
    heading: "Student log in",
    description: "Log in to join your class.",
    choice: "I'm a student",
    choiceHint: "Join your class with a code",
  },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ confirmation?: string; invitation?: string; role?: string }>;
}) {
  const { confirmation, invitation, role: requestedRole } = await searchParams;
  const role = parseLoginRole(requestedRole);
  const configured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
  const otherRole: LoginRole = role === "educator" ? "student" : "educator";

  return (
    <AuthCard
      role={role}
      heading={role ? ROLE_COPY[role].heading : "Practice Room"}
      description={role ? ROLE_COPY[role].description : "Choose how you want to log in."}
    >
      {confirmation === "expired" && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          That email link has already been used or has expired. Some school email
          systems open links to scan them, which uses them up. Request a new link
          and open it from the newest email.
        </p>
      )}
      {confirmation === "failed" && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          We couldn&apos;t finish signing you in from that email link. Links
          only work in the browser where you requested them, and they expire.
          Try logging in below, or contact your instructor for help.
        </p>
      )}
      {invitation === "failed" && (
        <p role="alert" className="mt-4 text-sm text-terracotta">
          This invitation is invalid or has expired. Contact your instructor for a new invitation.
        </p>
      )}
      {!configured ? (
        <p role="alert" className="mt-6 text-sm text-terracotta">
          Sign-in is not configured yet. Add the Supabase project settings to .env.local and restart the app.
        </p>
      ) : role ? (
        <>
          <LoginForm role={role} />
          <p className="mt-4 text-center text-sm text-charcoal/60">
            Not {role === "educator" ? "an educator" : "a student"}?{" "}
            <Link href={`/login?role=${otherRole}`} className="font-semibold text-charcoal underline">
              Log in as {otherRole === "educator" ? "an educator" : "a student"}
            </Link>
          </p>
        </>
      ) : (
        <div className="mt-6 space-y-3">
          {(["educator", "student"] as const).map((choice) => (
            <Link
              key={choice}
              href={`/login?role=${choice}`}
              className={`group flex items-center gap-4 rounded-panel border border-charcoal/15 bg-white p-4 transition focus-visible:outline focus-visible:outline-2 ${ROLE_THEME[choice].choice}`}
            >
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-charcoal ${ROLE_THEME[choice].badge}`}>
                <Icon name={ROLE_THEME[choice].icon} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-charcoal">{ROLE_COPY[choice].choice}</span>
                <span className="block text-xs text-charcoal/60">{ROLE_COPY[choice].choiceHint}</span>
              </span>
              <span aria-hidden="true" className="text-charcoal/40 transition group-hover:translate-x-0.5 group-hover:text-charcoal">
                →
              </span>
            </Link>
          ))}
        </div>
      )}
    </AuthCard>
  );
}
