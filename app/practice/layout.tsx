import { redirect } from "next/navigation";
import { AccountNameProvider } from "@/components/account/AccountName";
import { effectiveRole } from "@/lib/auth/authTypes";
import { accountDisplayName } from "@/lib/auth/profile";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  return (
    <AccountNameProvider name={accountDisplayName(user)} role={effectiveRole(user)}>
      {children}
    </AccountNameProvider>
  );
}
