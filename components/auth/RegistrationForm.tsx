"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { LoginRole } from "@/lib/auth/authTypes";
import { registerAccount } from "@/lib/auth/supabaseAuth";
import { ROLE_THEME } from "./roleTheme";

export function RegistrationForm({ role }: { role: LoginRole }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputClass = `mt-1 w-full rounded-panel border border-charcoal/20 px-3 py-2 text-sm outline-none focus:ring-2 ${ROLE_THEME[role].input}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const password = String(data.get("password") ?? "");
    if (password !== String(data.get("confirmPassword") ?? "")) {
      setError("Your passwords do not match.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await registerAccount({ email: String(data.get("email") ?? ""), password }, undefined, role);
      if (result.ok) {
        form.reset();
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setError(result.message);
    } catch { setError("We couldn’t reach the account service. Please try again."); }
    setSubmitting(false);
  }

  return (
    <form method="post" onSubmit={submit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-charcoal">Email</label>
        <input id="email" name="email" type="email" required maxLength={254} autoComplete="username" className={inputClass} />
      </div>
      <p id="registration-password-help" className="text-xs text-charcoal/60">Use a password between 8 and 128 characters.</p>
      {(["password", "confirmPassword"] as const).map(name => (
        <div key={name}>
          <label htmlFor={name} className="block text-sm font-medium text-charcoal">{name === "password" ? "Password" : "Confirm password"}</label>
          <input id={name} name={name} type="password" required minLength={8} maxLength={128} autoComplete="new-password" aria-describedby="registration-password-help" className={inputClass} />
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-terracotta">{error}</p>}
      <button type="submit" disabled={submitting} className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90 disabled:cursor-wait disabled:opacity-70">{submitting ? "Creating account…" : "Create account and request access"}</button>
      <p className="text-center text-sm text-charcoal/60">Already registered? <Link href={`/login?role=${role}`} className="font-semibold text-charcoal underline">Log in</Link></p>
    </form>
  );
}
