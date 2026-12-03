"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signOut } from "@/lib/auth/supabaseAuth";

// Sample screen: classes do not exist yet, so codes are never sent anywhere.
export function ClassCodeForm() {
  const router = useRouter();
  const [submitted, setSubmitted] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    setError(null);
    try {
      const { redirectTo } = await signOut();
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError("Could not sign out. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-4">
      <div>
        <label htmlFor="classCode" className="block text-sm font-medium text-charcoal">
          Class code
        </label>
        <input
          id="classCode"
          name="classCode"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={12}
          required
          onChange={() => setSubmitted(false)}
          placeholder="e.g. ABC123"
          className="mt-1 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm uppercase tracking-widest text-charcoal outline-none placeholder:normal-case placeholder:tracking-normal focus:border-terracotta focus:ring-2 focus:ring-terracotta/30"
        />
      </div>

      {submitted && (
        <p role="status" className="text-sm text-charcoal">
          Joining a class isn&apos;t available yet. Check back soon.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-terracotta">
          {error}
        </p>
      )}

      <button
        type="submit"
        className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream transition hover:bg-charcoal/90"
      >
        Join class
      </button>
      <button
        type="button"
        disabled={signingOut}
        onClick={handleSignOut}
        className="w-full text-center text-sm font-semibold text-charcoal underline disabled:opacity-60"
      >
        {signingOut ? "Signing out…" : "Sign out"}
      </button>
    </form>
  );
}
