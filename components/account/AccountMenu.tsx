"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { signOut } from "@/lib/auth/supabaseAuth";
import { Icon } from "@/components/ui/Icon";
import type { LoginRole } from "@/lib/auth/authTypes";
import { useAccountName, useAccountRole } from "./AccountName";

const MENU_LINKS: Record<LoginRole, { href: string; label: string }[]> = {
  educator: [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/sessions/new", label: "Create a practice session" },
    { href: "/clients", label: "My Clients" },
    { href: "/classes", label: "Classes" },
    { href: "/students", label: "Students" },
    { href: "/sessions", label: "Session logs" },
    { href: "/settings", label: "Settings" },
  ],
  student: [
    { href: "/courses", label: "Courses" },
    { href: "/sessions", label: "Session logs" },
    { href: "/courses/settings", label: "Settings" },
  ],
};

function isCurrentLink(href: string, pathname: string): boolean {
  // Individual session logs live under /sessions/<id>, but /sessions/new is session setup.
  if (href === "/sessions") return pathname === "/sessions" || (pathname.startsWith("/sessions/") && pathname !== "/sessions/new");
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function AccountMenu() {
  const router = useRouter();
  const pathname = usePathname();
  const accountName = useAccountName();
  const role = useAccountRole();
  const details = useRef<HTMLDetailsElement>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/account/access", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (response.ok) setIsAdmin((await response.json()).isAdmin === true);
      }).catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (details.current) details.current.open = false;
    setError(null);
  }, [pathname]);

  useEffect(() => {
    function close(event: PointerEvent) {
      if (!details.current?.contains(event.target as Node) && details.current)
        details.current.open = false;
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, []);

  async function handleSignOut() {
    if (pending) return;
    setPending(true);
    setError(null);
    try {
      const { redirectTo } = await signOut();
      router.replace(redirectTo);
      router.refresh();
    } catch {
      setError("Could not sign out. Please try again.");
      setPending(false);
    }
  }

  return (
    <details
      ref={details}
      className="relative text-left"
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current) {
          details.current.open = false;
          details.current.querySelector("summary")?.focus();
        }
      }}
    >
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-panel border border-charcoal/15 bg-white px-3 py-2 text-sm font-medium text-charcoal hover:bg-sage/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sage [&::-webkit-details-marker]:hidden">
        <Icon name="person" className="shrink-0" />
        <span className="max-w-[10rem] truncate sm:max-w-[16rem]" title={accountName ?? undefined}>
          {accountName ?? "Account"}
        </span>
        <span aria-hidden="true" className="text-xs text-charcoal/60">
          ⌄
        </span>
      </summary>
      <nav
        aria-label="Account"
        className="absolute right-0 top-full z-50 mt-2 w-56 rounded-panel border border-charcoal/15 bg-white p-2 shadow-lg"
      >
        <p className="px-3 py-2 text-xs font-semibold uppercase tracking-wider text-charcoal/50">
          {role === "student" ? "Student" : "Educator"}
        </p>
        {MENU_LINKS[role].map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isCurrentLink(link.href, pathname) ? "page" : undefined}
            className="block rounded-panel px-3 py-2.5 text-sm text-charcoal hover:bg-sage/15 aria-[current=page]:font-semibold"
          >
            {link.label}
          </Link>
        ))}
        {isAdmin && (
          <Link
            href="/admin"
            aria-current={pathname.startsWith("/admin") ? "page" : undefined}
            className="block rounded-panel px-3 py-2.5 text-sm text-charcoal hover:bg-sage/15 aria-[current=page]:font-semibold"
          >
            Administration
          </Link>
        )}
        <div className="my-1 border-t border-charcoal/10" />
        <button
          type="button"
          disabled={pending}
          onClick={handleSignOut}
          className="w-full rounded-panel px-3 py-2.5 text-left text-sm font-medium text-charcoal hover:bg-terracotta/10 disabled:opacity-60"
        >
          {pending ? "Signing out…" : "Sign out"}
        </button>
        {error && (
          <p role="alert" className="px-3 py-2 text-sm text-charcoal">
            {error}
          </p>
        )}
      </nav>
    </details>
  );
}
