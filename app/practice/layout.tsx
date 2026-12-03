import { redirect } from "next/navigation";
import { AccountNameProvider } from "@/components/account/AccountName";
import { profileDisplayName, readEducatorProfile } from "@/lib/auth/profile";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export default async function PracticeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  const profile = readEducatorProfile(user);
  return (
    <AccountNameProvider name={profile ? profileDisplayName(profile) : null}>
      {children}
    </AccountNameProvider>
  );
}
