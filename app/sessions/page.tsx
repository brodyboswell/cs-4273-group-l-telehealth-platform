import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { effectiveRole } from "@/lib/auth/authTypes";
import { auth } from "@/lib/auth/server";
import { usesBrowserSessions } from "@/lib/chat/storageMode";
import { listTranscripts } from "@/lib/chat/transcriptStore";
import { SessionDate, SessionStatus } from "@/components/session/SessionLog";

export const metadata: Metadata = { title: "Session logs · Practice Room" };
const PAGE_SIZE = 20;

export default async function SessionLogsPage({ searchParams }: {
  searchParams: Promise<{ page?: string }>;
}) {
  const user = await auth.getUser();
  if (!user) redirect("/login");
  const { page: input } = await searchParams;
  const page = input && /^\d{1,6}$/.test(input) ? Math.max(1, Number(input)) : 1;
  const browserOnly = usesBrowserSessions();
  const isStudent = effectiveRole(user) === "student";
  const sessions = await listTranscripts(user.id, { offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE + 1 });
  const hasNext = sessions.length > PAGE_SIZE;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-8 sm:py-16">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-charcoal/60">Your practice</p>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight">Session logs</h1>
        {isStudent
          ? <Link href="/courses" className="rounded-panel bg-charcoal px-4 py-2.5 text-sm font-semibold text-cream hover:bg-charcoal/90">Go to my courses</Link>
          : <Link href="/sessions/new" className="rounded-panel bg-charcoal px-4 py-2.5 text-sm font-semibold text-cream hover:bg-charcoal/90">Start a session</Link>}
      </div>
      <p className="mt-3 text-sm leading-relaxed text-charcoal/70">Revisit your conversations and saved feedback. Only sessions belonging to your account appear here.</p>
      {browserOnly ? (
        <section className="mt-8 rounded-panel border border-charcoal/15 bg-white p-8">
          <h2 className="text-lg font-semibold">History is unavailable in this environment</h2>
          <p className="mt-2 text-sm text-charcoal/70">This environment keeps conversations only in the current browser tab. They are not saved to your account.</p>
        </section>
      ) : sessions.length === 0 ? (
        <section className="mt-8 rounded-panel border border-charcoal/15 bg-white p-8">
          <h2 className="text-lg font-semibold">{page === 1 ? "No saved sessions yet" : "No sessions on this page"}</h2>
          <p className="mt-2 text-sm text-charcoal/70">{page === 1 ? "Your sessions will appear here once you start practicing. Conversations from older browser-only sessions cannot be recovered." : "Return to the first page to see your most recent sessions."}</p>
          {page > 1 && <Link href="/sessions" className="mt-4 inline-block text-sm underline">Most recent sessions</Link>}
        </section>
      ) : (
        <ul className="mt-8 space-y-3" aria-label="Saved sessions">
          {sessions.slice(0, PAGE_SIZE).map(session => (
            <li key={session.sessionId}>
              <Link href={`/sessions/${session.sessionId}`} className="block rounded-panel border border-charcoal/15 bg-white p-5 transition-colors hover:border-sage focus-visible:outline focus-visible:outline-2 focus-visible:outline-sage">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-semibold">{session.name || `Practice with ${session.personaName}`}</h2>
                  <SessionStatus endedAt={session.endedAt} />
                </div>
                <p className="mt-1 text-sm text-charcoal/70">Virtual client: {session.personaName}</p>
                <p className="mt-3 text-xs text-charcoal/60">Started <SessionDate value={session.createdAt} /></p>
                <p className="mt-2 text-sm font-medium">View session <span aria-hidden="true">→</span></p>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!browserOnly && (page > 1 || hasNext) && (
        <nav aria-label="Session history pages" className="mt-6 flex items-center justify-between gap-4 text-sm">
          <span>{page > 1 && <Link href={`/sessions?page=${page - 1}`} className="underline">Newer sessions</Link>}</span>
          <span>Page {page}</span>
          <span>{hasNext && <Link href={`/sessions?page=${page + 1}`} className="underline">Older sessions</Link>}</span>
        </nav>
      )}
    </main>
  );
}
