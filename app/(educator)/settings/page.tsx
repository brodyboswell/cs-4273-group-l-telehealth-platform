import type { Metadata } from "next";
import { PasswordForm } from "@/components/account/PasswordForm";
import { ProfileForm } from "@/components/account/ProfileForm";
import { PageHeader, PageShell, PANEL } from "@/components/educator/ui";
import { readEducatorProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings · Practice Room" };

export default async function SettingsPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const profile = readEducatorProfile(data.user);

  return (
    <PageShell>
      <PageHeader
        back={{ href: "/dashboard", label: "Dashboard" }}
        eyebrow="Account"
        title="Settings"
        description="Update your name and password."
      />
      <div className="mt-8 space-y-6">
        <section className={`${PANEL} p-6`} aria-labelledby="profile-heading">
          <h2 id="profile-heading" className="text-lg font-semibold">
            Profile
          </h2>
          <p className="mt-1 text-sm text-charcoal/65">Your title and name are shown in the account menu and to students in your classes.</p>
          <div className="mt-5">
            <ProfileForm initial={profile} submitLabel="Save changes" />
          </div>
        </section>
        <section className={`${PANEL} p-6`} aria-labelledby="account-heading">
          <h2 id="account-heading" className="text-lg font-semibold">
            Account
          </h2>
          <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_1fr]">
            <dt className="text-charcoal/60">Email</dt>
            <dd className="break-all font-medium">{data.user?.email ?? "—"}</dd>
            <dt className="text-charcoal/60">Role</dt>
            <dd className="font-medium">Educator</dd>
          </dl>
        </section>
        <section className={`${PANEL} p-6`} aria-labelledby="password-heading">
          <h2 id="password-heading" className="text-lg font-semibold">
            Password
          </h2>
          <p className="mt-1 text-sm text-charcoal/65">Enter your current password to choose a new one.</p>
          <div className="mt-5">
            <PasswordForm />
          </div>
        </section>
      </div>
    </PageShell>
  );
}
