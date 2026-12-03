"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { setInvitedPassword } from "@/lib/auth/supabaseAuth";

export function SetPasswordForm() {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
      const result = await setInvitedPassword(password);
      if (result.ok) {
        form.reset();
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setError(result.message);
    } catch {
      setError("We couldn’t reach the account service. Please try again.");
    }
    setSubmitting(false);
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="mt-6 space-y-4">
      <p id="password-help" className="text-xs text-charcoal/60">Use between 8 and 128 characters.</p>
      {(["password", "confirmPassword"] as const).map(name => (
        <div key={name}>
          <label htmlFor={name} className="block text-sm font-medium text-charcoal">{name === "password" ? "New password" : "Confirm password"}</label>
          <input id={name} name={name} type="password" autoComplete="new-password" required minLength={8} maxLength={128} aria-describedby="password-help" className="mt-1 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:border-sage focus:ring-2 focus:ring-sage/30" />
        </div>
      ))}
      {error && <p role="alert" className="text-sm text-terracotta">{error}</p>}
      <button type="submit" disabled={submitting} className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90 disabled:cursor-wait disabled:opacity-70">{submitting ? "Saving…" : "Save password and continue"}</button>
    </form>
  );
}
