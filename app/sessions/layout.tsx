import { redirect } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { AccountHeader } from "@/components/account/AccountHeader";
import { AccountNameProvider } from "@/components/account/AccountName";
import { effectiveRole } from "@/lib/auth/authTypes";
import { accountDisplayName, readEducatorProfile, readStudentProfile } from "@/lib/auth/profile";

export const dynamic = "force-dynamic";

export default async function SessionsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  const role = effectiveRole(user);
  const profile = role === "educator" ? readEducatorProfile(user) : readStudentProfile(user);
  if (!profile) redirect("/welcome");
  return (
    <AccountNameProvider name={accountDisplayName(user)} role={role}>
      <div className="min-h-dvh bg-cream text-charcoal">
        <AccountHeader />
        {children}
      </div>
    </AccountNameProvider>
  );
}
