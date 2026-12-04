"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { SMALL_BUTTON } from "./ui";

/** Shows a class code large enough to read from a projector, with a copy button. */
export function ClassCode({ code, large = false }: { code: string; large?: boolean }) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span
        className={`rounded-panel border border-dashed border-charcoal/30 bg-cream px-3 py-1.5 font-mono font-semibold tracking-[0.3em] ${large ? "text-3xl" : "text-lg"}`}
        aria-label={`Class code ${code.split("").join(" ")}`}
      >
        {code}
      </span>
      <button type="button" onClick={copy} className={SMALL_BUTTON}>
        <Icon name="copy" className="h-3.5 w-3.5" /> Copy code
      </button>
      <span role="status" className="text-xs text-charcoal/65">
        {copied === "yes" ? "Copied." : copied === "failed" ? "Couldn't copy. Select the code and copy it instead." : ""}
      </span>
    </div>
  );
}
