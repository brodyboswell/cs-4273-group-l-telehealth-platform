import type { Metadata } from "next";
import Link from "next/link";
import { isInvitationToken } from "@/lib/auth/invitations";

export const metadata: Metadata = {
  title: "Accept invitation · Practice Room",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function InvitationPage({ searchParams }: {
  searchParams: Promise<{ token_hash?: string }>;
}) {
  const { token_hash } = await searchParams;
  const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  return (
    <main className="flex min-h-dvh items-center justify-center bg-cream px-4 py-12">
      <div className="w-full max-w-sm rounded-panel border border-charcoal/15 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-charcoal">You’re invited to Practice Room</h1>
        {!configured || !isInvitationToken(token_hash) ? (
          <p role="alert" className="mt-4 text-sm text-charcoal/70">This invitation is unavailable. Contact your instructor for help.</p>
        ) : (
          <>
            <p className="mt-3 text-sm text-charcoal/70">Accept your invitation, then choose a password to finish setting up your account.</p>
            {/* Explicit acceptance prevents mail scanners and GET prefetches from consuming the token. */}
            <form method="post" action="/auth/invite/accept" className="mt-6">
              <input type="hidden" name="token_hash" value={token_hash} />
              <button type="submit" className="w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream hover:bg-charcoal/90">Accept invitation</button>
            </form>
          </>
        )}
        <Link href="/login" className="mt-5 inline-block text-sm text-charcoal underline">Back to log in</Link>
      </div>
    </main>
  );
}
