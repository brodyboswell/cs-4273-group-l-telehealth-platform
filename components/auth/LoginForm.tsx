"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/auth/supabaseAuth";
import type { LoginRole } from "@/lib/auth/authTypes";
import { ROLE_THEME } from "./roleTheme";

export function LoginForm({ role = "educator" }: { role?: LoginRole }) {
  const inputClass = `mt-1 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:ring-2 ${ROLE_THEME[role].input}`;
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Inputs are uncontrolled so credentials never enter React state; they are
  // read once on submit and the form is cleared before navigating away.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const credentials = {
      email: String(data.get("email") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    setSubmitting(true);
    setError(null);

    try {
      const result = await signIn(credentials, role);
      form.reset();
      if (result.ok) {
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setError(result.message);
    } catch {
      setError("We couldn't reach the account service. Please try again.");
    }
    setSubmitting(false);
  }

  return (
    <form method="post" onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-charcoal">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          className={inputClass}
        />
      </div>
      <div>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="password" className="block text-sm font-medium text-charcoal">
            Password
          </label>
          <Link href={`/forgot-password?role=${role}`} className="text-xs font-semibold text-charcoal/70 underline hover:text-charcoal">
            Forgot password?
          </Link>
        </div>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-terracotta">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream transition hover:bg-charcoal/90 disabled:cursor-wait disabled:opacity-70"
      >
        {submitting ? "Logging in…" : "Log in"}
      </button>
      <p className="text-center text-sm text-charcoal/60">
        Need an account? Ask your instructor for the registration link.
      </p>
    </form>
  );
}
