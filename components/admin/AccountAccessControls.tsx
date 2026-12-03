"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export function AccountAccessControls({ userId, approved }: { userId: string; approved: boolean }) {
  const router = useRouter();
  const [currentApproval, setCurrentApproval] = useState(approved);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setCurrentApproval(approved); setConfirming(false); }, [approved]);

  async function updateAccess(nextApproval: boolean) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/accounts/${encodeURIComponent(userId)}/access`, {
        method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ approved: nextApproval }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.approved !== nextApproval)
        throw new Error(typeof data?.error === "string" ? data.error : "Could not update access. Please refresh and try again.");
      setCurrentApproval(nextApproval);
      setConfirming(false);
      router.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update access.");
    } finally { setBusy(false); }
  }

  return <div className="max-w-sm space-y-2">
    <p className="text-xs font-semibold text-charcoal/70">{currentApproval ? "Approved" : "Awaiting approval"}</p>
    {currentApproval ? confirming ? <div className="rounded-panel border border-terracotta/30 p-3">
      <p className="text-sm">Remove this account’s approval? Saved sessions will be kept. End any active voice call separately.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => updateAccess(false)} disabled={busy} className="rounded-panel bg-terracotta px-3 py-2 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Removing…" : "Confirm removal"}</button>
        <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="rounded-panel border border-charcoal/20 px-3 py-2 text-sm disabled:opacity-60">Cancel</button>
      </div>
    </div> : <button type="button" onClick={() => { setConfirming(true); setError(null); }} className="rounded-panel border border-terracotta/40 px-4 py-2 text-sm font-semibold text-charcoal hover:bg-terracotta/10">Remove approval</button> :
      <button type="button" onClick={() => updateAccess(true)} disabled={busy} className="rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90 disabled:opacity-60">{busy ? "Approving…" : "Approve access"}</button>}
    {error && <p role="alert" className="text-sm text-terracotta">{error}</p>}
  </div>;
}
