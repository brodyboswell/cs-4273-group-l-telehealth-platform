import { redirect } from "next/navigation";

// Preserve old links without exposing a public registration form.
export default function SignupPage() {
  redirect("/login");
}
