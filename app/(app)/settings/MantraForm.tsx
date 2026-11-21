"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { DEFAULT_MANTRA, MANTRA_MAX } from "@/lib/domain/mantra";
import { mutate } from "@/lib/mutate";

/** The line over the Home hero. Saved in Settings, so changing it never needs a deploy. */
export default function MantraForm({ mantra }: { mantra: string }) {
  const router = useRouter();
  const [text, setText] = useState(mantra);
  const [msg, setMsg] = useState("");

  async function save(value: string) {
    setMsg("");
    const res = await mutate({ method: "PUT", url: "/api/settings", body: { key: "mantra", value } });
    if (!res.ok) return setMsg(res.error);
    setMsg(res.queued ? "Saved on this device, will sync" : "Saved");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <label className="block text-sm">
        <span className="sr-only">Mantra</span>
        <textarea
          rows={2}
          maxLength={MANTRA_MAX}
          value={text}
          onChange={(e) => { setText(e.target.value); setMsg(""); }}
          className="w-full rounded-lg border border-border bg-surface p-3 font-heading text-lg leading-snug outline-none focus:border-text"
        />
      </label>
      <div className="flex flex-wrap items-center gap-s2 text-sm">
        <button type="button" onClick={() => save(text)} disabled={!text.trim() || text.trim() === mantra} className="rounded-full bg-text px-5 py-2.5 font-medium text-surface disabled:opacity-40">Save mantra</button>
        <button type="button" onClick={() => { setText(DEFAULT_MANTRA); void save(""); }} disabled={mantra === DEFAULT_MANTRA && text === DEFAULT_MANTRA} className="text-muted underline underline-offset-4 disabled:opacity-40">Restore default</button>
        <span className="text-xs text-muted" aria-live="polite">{msg || `${text.length} of ${MANTRA_MAX}`}</span>
      </div>
    </div>
  );
}
