"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";

/** Ends the evening check-in: every routine session due today that is still open becomes "not done". */
export default function CloseToday({ day, open }: { day: string; open: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function close() {
    setBusy(true);
    setError("");
    const res = await mutate({ method: "POST", url: `/api/days/${day}/close` });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (!res.queued) router.refresh();
  }
  return (
    <div>
      <button type="button" onClick={close} disabled={busy} className="rounded-full border border-text px-4 py-2 text-sm font-medium disabled:opacity-60">
        {busy ? "Closing" : open > 0 ? `Close today · ${open} not done` : "Close today"}
      </button>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </div>
  );
}
