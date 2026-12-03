import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { LoginForm } from "@/components/auth/LoginForm";
import { parseLoginRole } from "@/lib/auth/authTypes";

export const metadata: Metadata = {
  title: "Create account · Practice Room",
};

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string }>;
}) {
  const role = parseLoginRole((await searchParams).role) ?? "educator";
  return (
    <AuthCard
      role={role}
      heading={role === "student" ? "Create a student account" : "Create an educator account"}
      description="Use an email address you can access."
    >
      {(!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ? (
        <p role="alert" className="mt-6 text-sm text-terracotta">
          Account creation is not configured yet. Add the Supabase project settings to .env.local and restart the app.
        </p>
      ) : <LoginForm mode="signup" role={role} />}
    </AuthCard>
  );
}
