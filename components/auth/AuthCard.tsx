import type { ReactNode } from "react";
import type { LoginRole } from "@/lib/auth/authTypes";
import { Icon } from "@/components/ui/Icon";
import { ROLE_THEME } from "./roleTheme";

export function AuthCard({
  role,
  heading,
  description,
  children,
}: {
  role?: LoginRole | null;
  heading: string;
  description: string;
  children: ReactNode;
}) {
  const theme = role ? ROLE_THEME[role] : null;
  return (
    <main className={`flex min-h-full items-center justify-center px-4 py-12 ${theme ? theme.backdrop : "bg-cream"}`}>
      <div className="w-full max-w-sm overflow-hidden rounded-panel border border-charcoal/15 bg-white shadow-sm">
        {theme && <div aria-hidden="true" className={`h-1.5 ${theme.stripe}`} />}
        <div className="p-8">
          {theme && (
            <div className="mb-4 flex items-center gap-3">
              <span className={`flex h-10 w-10 items-center justify-center rounded-full text-charcoal ${theme.badge}`}>
                <Icon name={theme.icon} />
              </span>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-charcoal ${theme.badge}`}>
                {theme.label}
              </span>
            </div>
          )}
          <h1 className="text-xl font-semibold text-charcoal">{heading}</h1>
          <p className="mt-1 text-sm text-charcoal/60">{description}</p>
          {children}
        </div>
      </div>
    </main>
  );
}
