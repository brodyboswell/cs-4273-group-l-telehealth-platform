"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { INPUT, PRIMARY_BUTTON } from "@/components/educator/ui";
import {
  EDUCATOR_TITLES,
  MAX_PERSON_NAME_LENGTH,
  parseEducatorProfile,
  type EducatorProfile,
  type EducatorProfileErrors,
} from "@/lib/auth/profile";
import { saveEducatorProfileAction } from "@/lib/auth/profileActions";

const FIELDS = ["title", "firstName", "lastName"] as const;

export function ProfileForm({
  initial,
  submitLabel,
  redirectTo,
  compact = false,
}: {
  initial?: EducatorProfile | null;
  submitLabel: string;
  /** Where to go after saving; stays on the page and confirms when omitted. */
  redirectTo?: string;
  /** Stacks the title above the names for narrow cards. */
  compact?: boolean;
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<EducatorProfileErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = Object.fromEntries(FIELDS.map((field) => [field, String(data.get(field) ?? "")]));
    setSaved(false);
    setMessage(null);
    const parsed = parseEducatorProfile(input);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      form.querySelector<HTMLElement>(`[name="${FIELDS.find((field) => parsed.errors[field])}"]`)?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const result = await saveEducatorProfileAction(parsed.profile);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setMessage(result.message ?? null);
        setPending(false);
        return;
      }
      if (redirectTo) {
        router.replace(redirectTo);
        router.refresh();
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setMessage("Could not save your profile. Please try again.");
    }
    setPending(false);
  }

  const fieldClass = `${INPUT} mt-1.5`;
  const help = (field: (typeof FIELDS)[number]) =>
    errors[field] && (
      <p id={`${field}-error`} className="mt-1 text-xs text-terracotta">
        {errors[field]}
      </p>
    );

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className="space-y-4">
      <div
        className={
          compact
            ? "grid grid-cols-2 gap-4 [&>*:first-child]:col-span-2"
            : "grid gap-4 sm:grid-cols-[8rem_1fr_1fr]"
        }
      >
        <div>
          <label htmlFor="title" className="block text-sm font-medium">
            Title
          </label>
          <select
            id="title"
            name="title"
            defaultValue={initial?.title ?? ""}
            disabled={pending}
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? "title-error" : undefined}
            className={fieldClass}
          >
            <option value="" disabled>
              Choose
            </option>
            {EDUCATOR_TITLES.map((title) => (
              <option key={title} value={title}>
                {title}
              </option>
            ))}
          </select>
          {help("title")}
        </div>
        <div>
          <label htmlFor="firstName" className="block text-sm font-medium">
            First name
          </label>
          <input
            id="firstName"
            name="firstName"
            autoComplete="given-name"
            defaultValue={initial?.firstName ?? ""}
            maxLength={MAX_PERSON_NAME_LENGTH}
            disabled={pending}
            aria-invalid={Boolean(errors.firstName)}
            aria-describedby={errors.firstName ? "firstName-error" : undefined}
            className={fieldClass}
          />
          {help("firstName")}
        </div>
        <div>
          <label htmlFor="lastName" className="block text-sm font-medium">
            Last name
          </label>
          <input
            id="lastName"
            name="lastName"
            autoComplete="family-name"
            defaultValue={initial?.lastName ?? ""}
            maxLength={MAX_PERSON_NAME_LENGTH}
            disabled={pending}
            aria-invalid={Boolean(errors.lastName)}
            aria-describedby={errors.lastName ? "lastName-error" : undefined}
            className={fieldClass}
          />
          {help("lastName")}
        </div>
      </div>
      {message && (
        <p role="alert" className="text-sm text-terracotta">
          {message}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-charcoal">
          Your profile has been updated.
        </p>
      )}
      <button type="submit" disabled={pending} className={`${PRIMARY_BUTTON} w-full ${compact ? "" : "sm:w-auto"}`}>
        {pending ? "Saving…" : submitLabel}
      </button>
    </form>
  );
}
