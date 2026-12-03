import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ProfileForm } from "@/components/account/ProfileForm";
import { AuthCard } from "@/components/auth/AuthCard";
import { effectiveRole, LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { readEducatorProfile } from "@/lib/auth/profile";
import { auth } from "@/lib/auth/server";

export const metadata: Metadata = { title: "Welcome · Practice Room" };
export const dynamic = "force-dynamic";

export default async function WelcomePage() {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  if (effectiveRole(user) !== "educator") redirect(LOGIN_DESTINATIONS.student);
  if (readEducatorProfile(user)) redirect(LOGIN_DESTINATIONS.educator);
  return (
    <AuthCard
      role="educator"
      heading="Welcome to Practice Room"
      description="Tell us how you'd like your name to appear. You can change this later in Settings."
    >
      <div className="mt-6">
        <ProfileForm compact submitLabel="Continue to dashboard" redirectTo={LOGIN_DESTINATIONS.educator} />
      </div>
    </AuthCard>
  );
}
