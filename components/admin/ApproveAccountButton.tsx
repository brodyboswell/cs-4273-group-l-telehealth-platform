"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ApproveAccountButton({ userId }: { userId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function approve() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/accounts/${encodeURIComponent(userId)}/approve`, { method: "POST" });
      if (!response.ok) throw new Error("Could not approve this account. Please refresh and try again.");
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not approve this account.");
    } finally { setBusy(false); }
  }
  return <div>
    <button type="button" onClick={approve} disabled={busy} className="rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90 disabled:opacity-60">{busy ? "Approving…" : "Approve access"}</button>
    {error && <p role="alert" className="mt-2 max-w-xs text-sm text-terracotta">{error}</p>}
  </div>;
}
