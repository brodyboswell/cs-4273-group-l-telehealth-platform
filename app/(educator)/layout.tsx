import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account/AccountHeader";
import { AccountNameProvider } from "@/components/account/AccountName";
import { effectiveRole, LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { profileDisplayName, readEducatorProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function EducatorLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) redirect("/login");
  if (effectiveRole(data.user) !== "educator") redirect(LOGIN_DESTINATIONS.student);
  const profile = readEducatorProfile(data.user);
  if (!profile) redirect("/welcome");
  return (
    <AccountNameProvider name={profileDisplayName(profile)}>
      <div className="min-h-dvh bg-cream text-charcoal">
        <AccountHeader />
        {children}
      </div>
    </AccountNameProvider>
  );
}
