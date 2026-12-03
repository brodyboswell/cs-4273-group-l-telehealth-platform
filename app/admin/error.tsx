"use client";
export default function AdminError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-xl px-6 py-12"><h1 className="text-2xl font-semibold">Administration is unavailable</h1><p role="alert" className="mt-3 text-sm">We couldn’t load this information. Please try again.</p><button type="button" onClick={reset} className="mt-5 rounded-panel bg-charcoal px-4 py-2 text-sm text-cream">Try again</button></main>;
}
