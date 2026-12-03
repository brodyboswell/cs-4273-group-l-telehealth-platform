"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { LoginRole } from "@/lib/auth/authTypes";
import { MIN_PASSWORD_LENGTH, parseNewPassword, type NewPasswordErrors } from "@/lib/auth/password";
import { resetPasswordAction } from "@/lib/auth/passwordActions";
import { ROLE_THEME } from "./roleTheme";

const FIELDS = [
  { name: "newPassword", label: "New password" },
  { name: "confirmPassword", label: "Confirm new password" },
] as const;

export function ResetPasswordForm({ role }: { role: LoginRole }) {
  const router = useRouter();
  const [errors, setErrors] = useState<NewPasswordErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = Object.fromEntries(FIELDS.map(({ name }) => [name, String(data.get(name) ?? "")]));
    setMessage(null);
    const parsed = parseNewPassword(input);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const result = await resetPasswordAction(input);
      if (result.ok) {
        form.reset();
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setErrors(result.errors ?? {});
      setMessage(result.message ?? null);
    } catch {
      setMessage("Could not reset your password. Please try again.");
    }
    setPending(false);
  }

  return (
    <form method="post" onSubmit={submit} noValidate aria-busy={pending} className="mt-6 space-y-4">
      {FIELDS.map(({ name, label }) => {
        const hint = name === "newPassword" ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : null;
        return (
          <div key={name}>
            <label htmlFor={name} className="block text-sm font-medium text-charcoal">
              {label}
            </label>
            <input
              id={name}
              name={name}
              type="password"
              autoComplete="new-password"
              disabled={pending}
              aria-invalid={Boolean(errors[name])}
              aria-describedby={errors[name] ? `${name}-error` : hint ? `${name}-hint` : undefined}
              className={`mt-1 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:ring-2 ${ROLE_THEME[role].input}`}
            />
            {errors[name] ? (
              <p id={`${name}-error`} className="mt-1 text-xs text-terracotta">
                {errors[name]}
              </p>
            ) : (
              hint && (
                <p id={`${name}-hint`} className="mt-1 text-xs text-charcoal/60">
                  {hint}
                </p>
              )
            )}
          </div>
        );
      })}
      {message && (
        <p role="alert" className="text-sm text-terracotta">
          {message}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream transition hover:bg-charcoal/90 disabled:cursor-wait disabled:opacity-70"
      >
        {pending ? "Saving…" : "Save new password"}
      </button>
    </form>
  );
}
