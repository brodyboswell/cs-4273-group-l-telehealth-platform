"use client";

import { useState } from "react";

export function RegistrationLink({ url }: { url: string }) {
  const [message, setMessage] = useState<string | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Registration link copied.");
    } catch { setMessage("Select the link above and copy it manually."); }
  }
  return <section className="mt-6 rounded-panel border border-charcoal/15 bg-white p-4" aria-labelledby="registration-link-title">
    <h2 id="registration-link-title" className="font-semibold">Student registration link</h2>
    <p className="mt-2 text-sm text-charcoal/70">Send this same link to students. They can register and request approval; access stays blocked until you approve them.</p>
    <div className="mt-3 flex flex-wrap gap-3">
      <input aria-label="Registration link" readOnly value={url} onFocus={event => event.currentTarget.select()} className="min-w-0 flex-1 rounded-panel border border-charcoal/20 px-3 py-2 text-sm" />
      <button type="button" onClick={copy} className="rounded-panel border border-charcoal/20 px-4 py-2 text-sm font-semibold hover:bg-cream">Copy registration link</button>
    </div>
    {message && <p role="status" className="mt-2 text-sm text-charcoal/70">{message}</p>}
  </section>;
}
