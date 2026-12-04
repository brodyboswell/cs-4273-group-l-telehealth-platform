"use client";

import Link from "next/link";
import { LOGIN_DESTINATIONS } from "@/lib/auth/authTypes";
import { AccountMenu } from "./AccountMenu";
import { useAccountRole } from "./AccountName";

export function AccountHeader() {
  const role = useAccountRole();
  return (
    <header className="flex h-header shrink-0 items-center justify-between gap-3 border-b border-charcoal/10 bg-cream px-4 sm:px-6">
      <Link
        href={LOGIN_DESTINATIONS[role]}
        className="rounded-sm text-base font-semibold text-charcoal underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
      >
        Practice Room
      </Link>
      <AccountMenu />
    </header>
  );
}
