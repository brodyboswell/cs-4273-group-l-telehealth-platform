"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { deleteClientAction, duplicateClientAction } from "@/lib/educator/actions";
import { DANGER_SMALL_BUTTON, SMALL_BUTTON } from "./ui";

export function ClientCardActions({ clientId, clientName }: { clientId: string; clientName: string }) {
  const router = useRouter();
  const [pending, setPending] = useState<"duplicate" | "delete" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: "duplicate" | "delete") {
    if (kind === "delete" && !window.confirm(`Delete ${clientName}? This can't be undone.`)) return;
    setPending(kind);
    setError(null);
    try {
      const result = kind === "delete" ? await deleteClientAction(clientId) : await duplicateClientAction(clientId);
      if (!result.ok) setError(result.message);
      else router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
    }
    setPending(null);
  }

  return (
    <div className="mt-4 border-t border-charcoal/10 pt-3">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/sessions/new?client=${clientId}`} className={SMALL_BUTTON}>
          <Icon name="chat" className="h-3.5 w-3.5" /> Test
        </Link>
        <Link href={`/assignments?client=${clientId}`} className={SMALL_BUTTON}>
          <Icon name="calendar" className="h-3.5 w-3.5" /> Assign
        </Link>
        <Link href={`/clients/${clientId}/edit`} className={SMALL_BUTTON}>
          <Icon name="pen" className="h-3.5 w-3.5" /> Edit
        </Link>
        <button type="button" onClick={() => run("duplicate")} disabled={pending !== null} className={SMALL_BUTTON}>
          <Icon name="copy" className="h-3.5 w-3.5" /> {pending === "duplicate" ? "Duplicating…" : "Duplicate"}
        </button>
        <button
          type="button"
          onClick={() => run("delete")}
          disabled={pending !== null}
          className={`${DANGER_SMALL_BUTTON} ml-auto`}
        >
          <Icon name="trash" className="h-3.5 w-3.5" /> {pending === "delete" ? "Deleting…" : "Delete"}
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-terracotta">
          {error}
        </p>
      )}
    </div>
  );
}
