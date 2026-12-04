"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { PRIMARY_BUTTON, SECONDARY_BUTTON } from "@/components/educator/ui";
import { saveBrowserSession } from "@/lib/chat/browserSession";
import { isRecord, isTranscript, isValidSessionId } from "@/lib/chat/validation";

const FAILED = "Could not start your session. Please try again.";

/** Starts a practice session for an assignment, or a free practice session, and opens it. */
export function StartSessionButton({
  request,
  label,
  secondary = false,
  confirmMessage,
}: {
  request: { assignmentId: string } | { practice: true; name: string };
  label: string;
  secondary?: boolean;
  confirmMessage?: string;
}) {
  const router = useRouter();
  // Reused on retry so a lost response doesn't start a second session.
  const requestId = useRef<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (pending || (confirmMessage && !window.confirm(confirmMessage))) return;
    setPending(true);
    setError(null);
    try {
      requestId.current ??= crypto.randomUUID();
      const response = await fetch("/api/sessions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ requestId: requestId.current, ...request }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(isRecord(data) && typeof data.error === "string" ? data.error : FAILED);
      if (!isRecord(data) || !isValidSessionId(data.sessionId)) throw new Error(FAILED);
      if (data.transcript !== undefined) {
        if (!isTranscript(data.transcript) || data.transcript.sessionId !== data.sessionId) throw new Error(FAILED);
        saveBrowserSession(data.transcript);
      }
      router.push(`/practice/${data.sessionId}`);
    } catch (startError) {
      setError(startError instanceof Error ? startError.message : FAILED);
      setPending(false);
    }
  }

  return (
    <>
      <button type="button" onClick={start} disabled={pending} className={secondary ? SECONDARY_BUTTON : PRIMARY_BUTTON}>
        {pending ? "Starting…" : label}
        {!pending && !secondary && <span aria-hidden="true">→</span>}
      </button>
      {error && (
        <p role="alert" className="basis-full text-sm text-terracotta">
          {error}
        </p>
      )}
    </>
  );
}
