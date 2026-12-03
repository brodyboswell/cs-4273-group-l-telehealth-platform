import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { adminData } from "@/lib/admin/store";
import { historyPage, isUserId } from "@/lib/admin/validation";
import { usesDatabaseSessions } from "@/lib/chat/storageMode";
import { SessionDate, SessionStatus } from "@/components/session/SessionLog";

const PAGE_SIZE = 20;
export default async function AdminSessionsPage({ searchParams }: { searchParams: Promise<{ page?: string; owner?: string }> }) {
  if (!await auth.getAdminUser()) notFound();
  const query = await searchParams;
  const page = historyPage(query.page);
  if (query.owner !== undefined && !isUserId(query.owner)) notFound();
  const ownerId = query.owner;
  if (!usesDatabaseSessions()) return <main className="pt-7"><h1 className="text-3xl font-semibold">All session logs</h1><p className="mt-4 text-sm">Session review requires Supabase transcript storage in this environment.</p></main>;
  const sessions = await adminData.listSessions({ offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE + 1, ownerId });
  const needsReview = sessions.slice(0, PAGE_SIZE).some(session => session.unavailable);
  const pageLink = (number: number) => `/admin/sessions?${new URLSearchParams({ page: String(number), ...(ownerId ? { owner: ownerId } : {}) })}`;
  return <main className="pt-7">
    <h1 className="text-3xl font-semibold">{ownerId ? "Student session logs" : "All session logs"}</h1>
    <p className="mt-3 text-sm text-charcoal/70">Review saved conversations and original feedback across learner accounts.</p>
    {ownerId && <Link href="/admin/sessions" className="mt-3 inline-block text-sm underline">Show all learners</Link>}
    {needsReview && <p role="status" className="mt-5 rounded-panel border border-terracotta/30 bg-white p-4 text-sm">Some saved sessions on this page use an unsupported or invalid format. They are marked for review below; other sessions are still available.</p>}
    {sessions.length === 0 ? <p className="mt-6 rounded-panel border border-charcoal/15 bg-white p-6 text-sm">No saved sessions on this page.</p> : <ul className="mt-6 space-y-3" aria-label="All saved sessions">
      {sessions.slice(0, PAGE_SIZE).map(session => <li key={session.sessionId}><Link href={`/admin/sessions/${session.sessionId}`} className="block rounded-panel border border-charcoal/15 bg-white p-5 hover:border-sage">
        <div className="flex flex-wrap items-start justify-between gap-3"><h2 className="font-semibold">{session.name}</h2>{session.unavailable ? <span className="rounded-full bg-terracotta/10 px-3 py-1 text-xs font-semibold">Needs review</span> : <SessionStatus endedAt={session.endedAt} />}</div>
        <p className="mt-2 break-all text-sm text-charcoal/70">Learner: {session.learnerEmail}</p>
        <p className="mt-1 text-sm text-charcoal/70">Virtual client: {session.personaName}</p>
        {session.unavailable && <p className="mt-2 text-sm text-charcoal/70">The stored record cannot be opened as a conversation yet. Select it for review information.</p>}
        <p className="mt-2 text-xs text-charcoal/60">Started <SessionDate value={session.createdAt} /></p>
      </Link></li>)}
    </ul>}
    {(page > 1 || sessions.length > PAGE_SIZE) && <nav aria-label="Session pages" className="mt-6 flex justify-between gap-3 text-sm"><span>{page > 1 && <Link href={pageLink(page - 1)} className="underline">Newer sessions</Link>}</span><span>Page {page}</span><span>{sessions.length > PAGE_SIZE && <Link href={pageLink(page + 1)} className="underline">Older sessions</Link>}</span></nav>}
  </main>;
}
