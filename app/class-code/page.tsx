import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/AuthCard";
import { ClassCodeForm } from "@/components/auth/ClassCodeForm";

export const metadata: Metadata = {
  title: "Enter class code · Practice Room",
};

export default function ClassCodePage() {
  return (
    <AuthCard role="student" heading="Join your class" description="Enter the class code your educator gave you.">
      <ClassCodeForm />
    </AuthCard>
  );
}
