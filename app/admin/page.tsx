import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth/server";
import { adminData } from "@/lib/admin/store";
import { historyPage } from "@/lib/admin/validation";
import { SessionDate } from "@/components/session/SessionLog";
import { AccountAccessControls } from "@/components/admin/AccountAccessControls";
import { RegistrationLink } from "@/components/admin/RegistrationLink";

const PAGE_SIZE = 20;

export default async function AdminAccountsPage({ searchParams }: { searchParams: Promise<{ page?: string; search?: string; status?: string }> }) {
  const administrator = await auth.getAdminUser();
  if (!administrator) notFound();
  const query = await searchParams;
  const page = historyPage(query.page);
  const search = typeof query.search === "string" ? query.search.trim().slice(0, 120) : "";
  const status = query.status === "approved" || query.status === "all" ? query.status : "pending";
  const accounts = await adminData.listAccounts({ offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE + 1, search, status });
  const pageLink = (number: number) => `/admin?${new URLSearchParams({ page: String(number), search, status })}`;
  return <main className="pt-7">
    <h1 className="text-3xl font-semibold">Manage accounts</h1>
    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-charcoal/70">Review registrations and approve students to use Practice Room. Email addresses are self-reported; confirm the student’s identity before approving access.</p>
    <RegistrationLink url="https://cs-4273-group-l-telehealth-platform.vercel.app/signup" />
    <form method="get" action="/admin" className="mt-6 flex flex-wrap items-end gap-3 rounded-panel border border-charcoal/15 bg-white p-4">
      <div className="min-w-0 flex-1"><label htmlFor="account-search" className="block text-sm font-medium">Find by email</label><input id="account-search" name="search" type="search" maxLength={120} defaultValue={search} className="mt-1 w-full rounded-panel border border-charcoal/20 px-3 py-2 text-sm" /></div>
      <div><label htmlFor="account-status" className="block text-sm font-medium">Status</label><select id="account-status" name="status" defaultValue={status} className="mt-1 rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm"><option value="pending">Pending approval</option><option value="approved">Approved</option><option value="all">All accounts</option></select></div>
      <button type="submit" className="rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream">Filter</button>
    </form>
    {accounts.length === 0 ? <div className="mt-8 rounded-panel border border-charcoal/15 bg-white p-6 text-sm">
      <p>{!search && status === "pending" && page === 1 ? "No accounts are awaiting approval. New registrations will appear here." : "No accounts match these filters."}</p>
      <Link href="/admin?status=all" className="mt-3 inline-block underline">View all accounts</Link>
    </div> : <ul className="mt-6 space-y-3" aria-label="Registered accounts">
      {accounts.slice(0, PAGE_SIZE).map(account => <li key={account.userId} className="flex flex-wrap items-center justify-between gap-4 rounded-panel border border-charcoal/15 bg-white p-5">
        <div className="min-w-0"><h2 className="break-all font-semibold">{account.email || "No email recorded"}</h2><p className="mt-1 text-xs text-charcoal/60">Registered <SessionDate value={account.createdAt} /></p><Link href={`/admin/sessions?owner=${account.userId}`} className="mt-2 inline-block text-sm underline">View sessions</Link></div>
        {account.userId === administrator.id ? <span className="rounded-full bg-sage/20 px-3 py-1 text-xs font-semibold">Administrator account</span> : <AccountAccessControls userId={account.userId} approved={account.approved} />}
      </li>)}
    </ul>}
    {(page > 1 || accounts.length > PAGE_SIZE) && <nav aria-label="Account pages" className="mt-6 flex justify-between gap-3 text-sm"><span>{page > 1 && <Link href={pageLink(page - 1)} className="underline">Previous</Link>}</span><span>Page {page}</span><span>{accounts.length > PAGE_SIZE && <Link href={pageLink(page + 1)} className="underline">Next</Link>}</span></nav>}
  </main>;
}
