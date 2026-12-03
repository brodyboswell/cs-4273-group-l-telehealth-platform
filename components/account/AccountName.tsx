"use client";

import { createContext, useContext, type ReactNode } from "react";

const AccountNameContext = createContext<string | null>(null);

/** Supplies the signed-in educator's display name to the Account menu. */
export function AccountNameProvider({ name, children }: { name: string | null; children: ReactNode }) {
  return <AccountNameContext.Provider value={name}>{children}</AccountNameContext.Provider>;
}

export function useAccountName(): string | null {
  return useContext(AccountNameContext);
}
