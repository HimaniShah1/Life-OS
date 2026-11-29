"use client";
import { Sparkles } from "lucide-react";
import { useState } from "react";

/** One clear next action and why, so there is nothing to decide. */
export default function NowAction({ headline, reasons }: { headline: string; reasons: string[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-s1">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex items-center gap-1.5 text-sm font-medium text-text underline-offset-4 hover:underline">
        <Sparkles size={15} strokeWidth={1.5} /> What should I do now?
      </button>
      {open && (
        <div role="status" className="mt-2 rounded-xl bg-[#fbeee0] p-s2">
          <p className="font-heading text-lg leading-snug">{headline}</p>
          <p className="mt-1 text-xs text-muted">Because {reasons.join(" and ")}.</p>
        </div>
      )}
    </div>
  );
}
