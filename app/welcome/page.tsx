import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/ProfileForm";
import { AuthCard } from "@/components/auth/AuthCard";
import { effectiveRole, LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { readEducatorProfile, readPartialProfile, readStudentProfile } from "@/lib/auth/profile";
import { auth } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Welcome · Practice Room" };
export const dynamic = "force-dynamic";

/** First-login profile prompt for both roles. */
export default async function WelcomePage() {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  const role = effectiveRole(user);
  const isStudent = role === "student";
  if (isStudent ? readStudentProfile(user) : readEducatorProfile(user)) redirect(LOGIN_DESTINATIONS[role]);
  return (
    <AuthCard
      role={role}
      heading="Welcome to Practice Room"
      description={
        isStudent
          ? "Tell us your name, and your gender if you'd like. Educators of classes you join will see both. You can change them later in Settings."
          : "Tell us how you'd like your name to appear. You can change this later in Settings."
      }
    >
      <div className="mt-6">
        <ProfileForm
          compact
          variant={role}
          initial={readPartialProfile(user)}
          submitLabel={isStudent ? "Continue to courses" : "Continue to dashboard"}
          redirectTo={LOGIN_DESTINATIONS[role]}
        />
      </div>
    </AuthCard>
  );
}
