"use client";

import { useState, type FormEvent } from "react";
import { INPUT, PRIMARY_BUTTON } from "@/components/educator/ui";
import {
  MIN_PASSWORD_LENGTH,
  parsePasswordChange,
  type PasswordChangeErrors,
} from "@/lib/auth/password";
import { changePasswordAction } from "@/lib/auth/passwordActions";

const FIELDS = [
  { name: "currentPassword", label: "Current password", autoComplete: "current-password" },
  { name: "newPassword", label: "New password", autoComplete: "new-password" },
  { name: "confirmPassword", label: "Confirm new password", autoComplete: "new-password" },
] as const;

export function PasswordForm() {
  const [errors, setErrors] = useState<PasswordChangeErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = Object.fromEntries(FIELDS.map(({ name }) => [name, String(data.get(name) ?? "")]));
    setSaved(false);
    setMessage(null);
    const focusFirstError = (found: PasswordChangeErrors) =>
      form.querySelector<HTMLElement>(`[name="${FIELDS.find(({ name }) => found[name])?.name}"]`)?.focus();

    const parsed = parsePasswordChange(input);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      focusFirstError(parsed.errors);
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const result = await changePasswordAction(input);
      if (result.ok) {
        form.reset();
        setSaved(true);
      } else {
        setErrors(result.errors ?? {});
        setMessage(result.message ?? null);
        if (result.errors) focusFirstError(result.errors);
      }
    } catch {
      setMessage("Could not change your password. Please try again.");
    }
    setPending(false);
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className="space-y-4">
      <div className="grid gap-4 sm:max-w-md">
        {FIELDS.map(({ name, label, autoComplete }) => {
          const hint = name === "newPassword" ? `Use at least ${MIN_PASSWORD_LENGTH} characters.` : null;
          const describedBy = [errors[name] && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(" ");
          return (
            <div key={name}>
              <label htmlFor={name} className="block text-sm font-medium">
                {label}
              </label>
              <input
                id={name}
                name={name}
                type="password"
                autoComplete={autoComplete}
                disabled={pending}
                aria-invalid={Boolean(errors[name])}
                aria-describedby={describedBy || undefined}
                className={`${INPUT} mt-1.5`}
              />
              {hint && !errors[name] && (
                <p id={`${name}-hint`} className="mt-1 text-xs text-charcoal/60">
                  {hint}
                </p>
              )}
              {errors[name] && (
                <p id={`${name}-error`} className="mt-1 text-xs text-terracotta">
                  {errors[name]}
                </p>
              )}
            </div>
          );
        })}
      </div>
      {message && (
        <p role="alert" className="text-sm text-terracotta">
          {message}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-charcoal">
          Your password has been changed.
        </p>
      )}
      <button type="submit" disabled={pending} className={`${PRIMARY_BUTTON} w-full sm:w-auto`}>
        {pending ? "Changing…" : "Change password"}
      </button>
    </form>
  );
}
