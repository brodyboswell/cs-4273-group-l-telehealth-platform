import { redirect } from "next/navigation";
import { AccountHeader } from "@/components/account/AccountHeader";
import { AccountNameProvider } from "@/components/account/AccountName";
import { effectiveRole, LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { accountDisplayName, readStudentProfile } from "@/lib/auth/profile";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function CoursesLayout({ children }: { children: React.ReactNode }) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  if (effectiveRole(user) !== "student") redirect(LOGIN_DESTINATIONS.educator);
  if (!readStudentProfile(user)) redirect("/welcome");
  return (
    <AccountNameProvider name={accountDisplayName(user)} role="student">
      <div className="min-h-dvh bg-cream text-charcoal">
        <AccountHeader />
        {children}
      </div>
    </AccountNameProvider>
  );
}
