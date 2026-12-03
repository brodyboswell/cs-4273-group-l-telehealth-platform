import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/auth/AuthCard";
import { ResetPasswordForm } from "@/components/auth/ResetPasswordForm";
import { effectiveRole } from "@/lib/auth/authTypes";
import { RECOVERY_COOKIE } from "@/lib/auth/recovery";
import { auth } from "@/lib/auth/server";

export const metadata: Metadata = {
  title: "Choose a new password · Practice Room",
};
export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const user = await auth.getUser();
  if (!user) redirect("/forgot-password");
  const role = effectiveRole(user);
  const fromResetLink = (await cookies()).get(RECOVERY_COOKIE)?.value === user.id;
  return (
    <AuthCard
      role={role}
      heading="Choose a new password"
      description={
        fromResetLink
          ? "Enter a new password for your account."
          : "Your reset has expired. Request a new code to continue."
      }
    >
      {fromResetLink ? (
        <ResetPasswordForm role={role} />
      ) : (
        <Link
          href={`/forgot-password?role=${role}`}
          className="mt-6 inline-block text-sm font-semibold text-charcoal underline"
        >
          Request a new code
        </Link>
      )}
    </AuthCard>
  );
}
