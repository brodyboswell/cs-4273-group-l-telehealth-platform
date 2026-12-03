"use client";

export default function ApprovalError({ reset }: { reset: () => void }) {
  return <main className="mx-auto max-w-md px-6 py-16">
    <h1 className="text-xl font-semibold">Approval status is unavailable</h1>
    <p role="alert" className="mt-3 text-sm">We couldn’t check your access right now. Please try again or contact your instructor.</p>
    <button type="button" onClick={reset} className="mt-6 rounded-panel bg-charcoal px-4 py-2 text-sm text-cream">Try again</button>
  </main>;
}
