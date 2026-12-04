"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { createClassAction } from "@/lib/educator/classActions";
import { MAX_CLASS_NAME_LENGTH } from "@/lib/educator/validation";
import { INPUT, PANEL, PRIMARY_BUTTON } from "./ui";

export function ClassCreator() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    setPending(true);
    setError(null);
    try {
      const result = await createClassAction(name);
      if (!result.ok) {
        setError(result.message);
        inputRef.current?.focus();
        setPending(false);
        return;
      }
      router.push(`/classes/${result.id}?created=1`);
      router.refresh();
    } catch {
      setError("Could not create this class. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate aria-busy={pending} className={`${PANEL} p-5`}>
      <label htmlFor="class-name" className="block text-sm font-semibold">
        Create a class
      </label>
      <div className="mt-2 flex flex-col gap-3 sm:flex-row">
        <input
          ref={inputRef}
          id="class-name"
          name="name"
          autoComplete="off"
          maxLength={MAX_CLASS_NAME_LENGTH}
          placeholder="e.g., SWK 5013 Clinical Interviewing, Spring"
          aria-invalid={Boolean(error)}
          aria-describedby="class-name-help"
          disabled={pending}
          className={INPUT}
        />
        <button type="submit" disabled={pending} className={`${PRIMARY_BUTTON} shrink-0`}>
          <Icon name="plus" className="h-4 w-4" /> {pending ? "Creating…" : "Create class"}
        </button>
      </div>
      <p
        id="class-name-help"
        role={error ? "alert" : undefined}
        className={`mt-2 text-xs ${error ? "text-terracotta" : "text-charcoal/65"}`}
      >
        {error ?? "You'll get a class code to share. Students enter it on their Courses page to join."}
      </p>
    </form>
  );
}
