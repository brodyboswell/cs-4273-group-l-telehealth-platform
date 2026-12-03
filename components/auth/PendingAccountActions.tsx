"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth/supabaseAuth";

export function PendingAccountActions() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function logout() {
    setPending(true);
    setError(null);
    try {
      await signOut();
      router.replace("/login");
      router.refresh();
    } catch {
      setError("Could not sign out. Please try again.");
      setPending(false);
    }
  }
  return (
    <div className="mt-6 space-y-3">
      <form method="get" action="/account/pending">
        <button type="submit" className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90">Check approval</button>
      </form>
      <button type="button" onClick={logout} disabled={pending} className="w-full rounded-panel border border-charcoal/20 px-4 py-2 text-sm text-charcoal hover:bg-cream disabled:opacity-60">{pending ? "Signing out…" : "Sign out"}</button>
      {error && <p role="alert" className="text-sm text-terracotta">{error}</p>}
    </div>
  );
}
