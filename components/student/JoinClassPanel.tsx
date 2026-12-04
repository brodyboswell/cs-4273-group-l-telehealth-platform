"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { INPUT, PANEL, PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/educator/ui";
import { Icon } from "@/components/ui/Icon";
import { joinClassAction } from "@/lib/student/actions";

export function JoinClassPanel() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<{ id: string; message: string } | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get("classCode") ?? "");
    setPending(true);
    setError(null);
    setJoined(null);
    try {
      const result = await joinClassAction(code);
      if (!result.ok) {
        setError(result.message);
        inputRef.current?.focus();
      } else {
        form.reset();
        setOpen(false);
        setJoined({
          id: result.classId,
          message: result.alreadyMember
            ? `You're already in ${result.className}.`
            : `You joined ${result.className}.`,
        });
        router.refresh();
      }
    } catch {
      setError("Could not join this class. Please try again.");
    }
    setPending(false);
  }

  return (
    <div className="mt-6">
      {!open && (
        <button type="button" onClick={() => setOpen(true)} className={PRIMARY_BUTTON}>
          <Icon name="plus" className="h-4 w-4" /> Add a class
        </button>
      )}
      {joined && (
        <p role="status" className="mt-4 rounded-panel border border-sage/50 bg-sage/15 p-3 text-sm">
          {joined.message}{" "}
          <Link href={`/courses/${joined.id}`} className="font-semibold underline underline-offset-4">
            Open class
          </Link>
        </p>
      )}
      {open && (
        <form onSubmit={submit} noValidate aria-busy={pending} className={`${PANEL} p-5`}>
          <label htmlFor="classCode" className="block text-sm font-semibold">
            Class code
          </label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              ref={inputRef}
              id="classCode"
              name="classCode"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={12}
              placeholder="e.g. K7MPQ2"
              aria-invalid={Boolean(error)}
              aria-describedby="classCode-help"
              disabled={pending}
              className={`${INPUT} uppercase tracking-widest placeholder:normal-case placeholder:tracking-normal`}
            />
            <button type="submit" disabled={pending} className={`${PRIMARY_BUTTON} shrink-0`}>
              {pending ? "Joining…" : "Join class"}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setOpen(false);
                setError(null);
              }}
              className={`${SECONDARY_BUTTON} shrink-0`}
            >
              Cancel
            </button>
          </div>
          <p
            id="classCode-help"
            role={error ? "alert" : undefined}
            className={`mt-2 text-xs ${error ? "text-terracotta" : "text-charcoal/65"}`}
          >
            {error ?? "Enter the code your educator shared with the class."}
          </p>
        </form>
      )}
    </div>
  );
}
