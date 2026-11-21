"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEFAULT_QUOTES, parseQuotes, QUOTES_MAX } from "@/lib/domain/quotes";
import { mutate } from "@/lib/mutate";

/** One quote per line. Home shows one a day and the refresh button shows another. */
export default function QuotesForm({ quotes }: { quotes: string[] }) {
  const router = useRouter();
  const saved = quotes.join("\n");
  const [text, setText] = useState(saved);
  const [msg, setMsg] = useState("");
  const count = parseQuotes(text).length;

  async function save(value: string) {
    setMsg("");
    const res = await mutate({ method: "PUT", url: "/api/settings", body: { key: "quotes", value } });
    if (!res.ok) return setMsg(res.error);
    setMsg(res.queued ? "Saved on this device, will sync" : "Saved");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        <span className="sr-only">Quotes, one per line</span>
        <textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setMsg(""); }} className="w-full rounded-lg border border-border bg-surface p-3 text-sm leading-relaxed outline-none focus:border-text" />
      </label>
      <div className="flex flex-wrap items-center gap-s2 text-sm">
        <button type="button" onClick={() => save(text)} disabled={count === 0 || parseQuotes(text).join("\n") === saved} className="rounded-full bg-text px-5 py-2.5 font-medium text-surface disabled:opacity-40">Save quotes</button>
        <button type="button" onClick={() => { setText(DEFAULT_QUOTES.join("\n")); void save(""); }} className="text-muted underline underline-offset-4">Restore defaults</button>
        <span className="text-xs text-muted" aria-live="polite">{msg || `${count} of ${QUOTES_MAX}`}</span>
      </div>
    </div>
  );
}
