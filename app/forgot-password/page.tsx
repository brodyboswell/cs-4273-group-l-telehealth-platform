import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { parseLoginRole } from "@/lib/auth/authTypes";

export const metadata: Metadata = {
  title: "Forgot password · Practice Room",
};

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const role = parseLoginRole((await searchParams).role);
  return (
    <AuthCard
      role={role}
      heading="Reset your password"
      description="Enter your account email and we'll send you a code to choose a new password."
    >
      <ForgotPasswordForm role={role} />
    </AuthCard>
  );
}
