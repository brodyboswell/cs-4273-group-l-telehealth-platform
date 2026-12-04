"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { INPUT, PRIMARY_BUTTON } from "@/components/educator/ui";
import {
  EDUCATOR_TITLES,
  MAX_PERSON_NAME_LENGTH,
  PERSON_GENDERS,
  parseEducatorProfile,
  parseStudentProfile,
  type EducatorProfile,
  type EducatorProfileErrors,
  type StudentProfile,
} from "@/lib/auth/profile";
import { saveEducatorProfileAction } from "@/lib/auth/profileActions";
import { saveStudentProfileAction } from "@/lib/student/actions";

const EDUCATOR_FIELDS = ["title", "firstName", "lastName", "gender"] as const;
const STUDENT_FIELDS = ["firstName", "lastName", "gender"] as const;

export function ProfileForm({
  initial,
  submitLabel,
  redirectTo,
  compact = false,
  variant = "educator",
}: {
  initial?: Partial<EducatorProfile> | Partial<StudentProfile> | null;
  submitLabel: string;
  /** Where to go after saving; stays on the page and confirms when omitted. */
  redirectTo?: string;
  /** Stacks the title above the names for narrow cards. */
  compact?: boolean;
  /** Students have no title. */
  variant?: "educator" | "student";
}) {
  const router = useRouter();
  const [errors, setErrors] = useState<EducatorProfileErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const isStudent = variant === "student";
  const fields: readonly (keyof EducatorProfile)[] = isStudent ? STUDENT_FIELDS : EDUCATOR_FIELDS;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const input = Object.fromEntries(fields.map((field) => [field, String(data.get(field) ?? "")]));
    setSaved(false);
    setMessage(null);
    const parsed = isStudent ? parseStudentProfile(input) : parseEducatorProfile(input);
    if (!parsed.ok) {
      const parsedErrors: EducatorProfileErrors = parsed.errors;
      setErrors(parsedErrors);
      form.querySelector<HTMLElement>(`[name="${fields.find((field) => parsedErrors[field])}"]`)?.focus();
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const result = isStudent
        ? await saveStudentProfileAction(parsed.profile)
        : await saveEducatorProfileAction(parsed.profile);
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
  const help = (field: keyof EducatorProfile) =>
    errors[field] && (
      <p id={`${field}-error`} className="mt-1 text-xs text-terracotta">
        {errors[field]}
      </p>
    );
  const initialTitle = initial && "title" in initial ? initial.title : undefined;

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className="space-y-4">
      <div
        className={
          isStudent
            ? "grid gap-4 sm:grid-cols-2"
            : compact
              ? "grid grid-cols-2 gap-4 [&>*:first-child]:col-span-2"
              : "grid gap-4 sm:grid-cols-[8rem_1fr_1fr]"
        }
      >
        {!isStudent && (
          <div>
            <label htmlFor="title" className="block text-sm font-medium">
              Title
            </label>
            <select
              id="title"
              name="title"
              defaultValue={initialTitle ?? ""}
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
        )}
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
      <div className={compact ? undefined : "sm:max-w-xs"}>
        <label htmlFor="gender" className="block text-sm font-medium">
          Gender <span className="font-normal text-charcoal/60">(optional)</span>
        </label>
        <select
          id="gender"
          name="gender"
          defaultValue={initial?.gender ?? ""}
          disabled={pending}
          aria-invalid={Boolean(errors.gender)}
          aria-describedby={errors.gender ? "gender-error" : "gender-help"}
          className={fieldClass}
        >
          <option value="">Not set</option>
          {PERSON_GENDERS.map((gender) => (
            <option key={gender} value={gender}>
              {gender}
            </option>
          ))}
        </select>
        {help("gender") || (
          <p id="gender-help" className="mt-1 text-xs text-charcoal/60">
            You can change this anytime in Settings.
          </p>
        )}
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
