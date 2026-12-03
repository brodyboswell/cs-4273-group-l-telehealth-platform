"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { LoginRole } from "@/lib/auth/authTypes";
import { verifyResetCodeAction } from "@/lib/auth/passwordActions";
import { parseResetCode, resetEmailError, type ResetCodeErrors } from "@/lib/auth/resetCode";
import { requestPasswordReset } from "@/lib/auth/supabaseAuth";
import { ROLE_THEME } from "./roleTheme";

const SLOW_REQUEST_MS = 8000;
const PRIMARY =
  "w-full rounded-panel bg-charcoal px-4 py-2 text-sm font-semibold text-cream transition hover:bg-charcoal/90 disabled:cursor-wait disabled:opacity-70";
const TEXT_BUTTON = "font-semibold text-charcoal underline disabled:cursor-wait disabled:opacity-60";

export function ForgotPasswordForm({ role }: { role: LoginRole | null }) {
  const router = useRouter();
  const loginHref = role ? `/login?role=${role}` : "/login";
  const inputClass = `mt-1 w-full rounded-panel border border-charcoal/20 bg-white px-3 py-2 text-sm text-charcoal outline-none focus:ring-2 ${role ? ROLE_THEME[role].input : "focus:ring-charcoal/20"}`;
  const [email, setEmail] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [slow, setSlow] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errors, setErrors] = useState<ResetCodeErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function sendCode(address: string) {
    setSending(true);
    setMessage(null);
    setResent(false);
    // Supabase sends the email before it responds, which can take a while.
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_REQUEST_MS);
    try {
      const result = await requestPasswordReset(address, window.location.origin);
      if (result.ok) {
        if (email) setResent(true);
        setEmail(address);
      } else setMessage(result.message);
    } catch {
      setMessage("We couldn't reach the account service. Please try again.");
    }
    window.clearTimeout(slowTimer);
    setSlow(false);
    setSending(false);
  }

  async function handleEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const address = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    const emailError = resetEmailError(address);
    if (emailError) {
      setErrors({ email: emailError });
      return;
    }
    setErrors({});
    await sendCode(address);
  }

  async function handleCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = { email, code: String(new FormData(event.currentTarget).get("code") ?? "") };
    setMessage(null);
    setResent(false);
    const parsed = parseResetCode(input);
    if (!parsed.ok) {
      setErrors(parsed.errors);
      return;
    }
    setErrors({});
    setVerifying(true);
    try {
      const result = await verifyResetCodeAction(input);
      if (result.ok) {
        router.replace(result.redirectTo);
        router.refresh();
        return;
      }
      setErrors(result.errors ?? {});
      setMessage(result.message ?? null);
    } catch {
      setMessage("We couldn't check that code. Please try again.");
    }
    setVerifying(false);
  }

  const status = (
    <>
      {message && (
        <p role="alert" className="text-sm text-terracotta">
          {message}
        </p>
      )}
      {slow && (
        <p role="status" className="text-xs text-charcoal/70">
          Still sending. The email service can take up to a minute; please keep this page open.
        </p>
      )}
    </>
  );

  if (email) {
    return (
      <form method="post" onSubmit={handleCode} noValidate aria-busy={verifying} className="mt-6 space-y-4">
        <p role="status" className="text-sm text-charcoal">
          If an account uses <span className="font-semibold">{email}</span>, we&apos;ve emailed it a code. It can
          take a few minutes to arrive, so check your spam or junk folder too.
        </p>
        <div>
          <label htmlFor="code" className="block text-sm font-medium text-charcoal">
            Reset code
          </label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={14}
            disabled={verifying}
            aria-invalid={Boolean(errors.code)}
            aria-describedby={errors.code ? "code-error" : undefined}
            className={`${inputClass} text-center font-mono text-lg tracking-[0.3em]`}
          />
          {errors.code && (
            <p id="code-error" className="mt-1 text-xs text-terracotta">
              {errors.code}
            </p>
          )}
        </div>
        {status}
        {resent && (
          <p role="status" className="text-xs text-charcoal/70">
            A new code is on its way. Earlier codes no longer work.
          </p>
        )}
        <button type="submit" disabled={verifying || sending} className={PRIMARY}>
          {verifying ? "Checking…" : "Continue"}
        </button>
        <p className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-charcoal/60">
          <button type="button" onClick={() => sendCode(email)} disabled={sending || verifying} className={TEXT_BUTTON}>
            {sending ? "Sending…" : "Send a new code"}
          </button>
          <button
            type="button"
            onClick={() => {
              setEmail(null);
              setErrors({});
              setMessage(null);
              setResent(false);
            }}
            disabled={sending || verifying}
            className={TEXT_BUTTON}
          >
            Use a different email
          </button>
        </p>
      </form>
    );
  }

  return (
    <form method="post" onSubmit={handleEmail} noValidate className="mt-6 space-y-4">
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-charcoal">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          aria-invalid={Boolean(errors.email)}
          aria-describedby={errors.email ? "email-error" : undefined}
          className={inputClass}
        />
        {errors.email && (
          <p id="email-error" className="mt-1 text-xs text-terracotta">
            {errors.email}
          </p>
        )}
      </div>
      {status}
      <button type="submit" disabled={sending} className={PRIMARY}>
        {sending ? "Sending…" : "Email me a code"}
      </button>
      <p className="text-center text-sm text-charcoal/60">
        Remembered it?{" "}
        <Link href={loginHref} className="font-semibold text-charcoal underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
