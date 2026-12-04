"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { LoginRole } from "@/lib/auth/authTypes";

const AccountNameContext = createContext<{ name: string | null; role: LoginRole }>({
  name: null,
  role: "educator",
});

/** Supplies the signed-in user's display name and role to the account header and menu. */
export function AccountNameProvider({
  name,
  role = "educator",
  children,
}: {
  name: string | null;
  role?: LoginRole;
  children: ReactNode;
}) {
  return <AccountNameContext.Provider value={{ name, role }}>{children}</AccountNameContext.Provider>;
}

export function useAccountName(): string | null {
  return useContext(AccountNameContext).name;
}

export function useAccountRole(): LoginRole {
  return useContext(AccountNameContext).role;
}
