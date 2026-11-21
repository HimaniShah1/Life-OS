"use client";
import { useState } from "react";
import { mutate } from "@/lib/mutate";

const area = "mt-1 w-full rounded-lg border border-border bg-surface p-3 text-sm font-normal outline-none focus:border-text";

export default function ReviewNotes({ weekStart, initial }: { weekStart: string; initial: { wins: string; blockers: string; nextFocus: string } }) {
  const [v, setV] = useState(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  async function save() {
    setState("saving");
    const res = await mutate({ method: "PUT", url: `/api/reviews/${weekStart}`, body: v });
    if (!res.ok) {
      setError(res.error);
      return setState("error");
    }
    setState("saved");
  }

  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLTextAreaElement>) => { setV({ ...v, [k]: e.target.value }); setState("idle"); };
  return (
    <section className="space-y-s2">
      <label className="block text-sm font-medium">What went well<textarea rows={3} className={area} value={v.wins} onChange={set("wins")} placeholder="A win, however small" /></label>
      <label className="block text-sm font-medium">What got in the way<textarea rows={3} className={area} value={v.blockers} onChange={set("blockers")} placeholder="Be specific" /></label>
      <label className="block text-sm font-medium">The one focus for next week<textarea rows={3} className={area} value={v.nextFocus} onChange={set("nextFocus")} placeholder="One thing" /></label>
      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={state === "saving"} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface">{state === "saving" ? "Saving" : "Save review"}</button>
        <span className="text-xs text-muted" aria-live="polite">{state === "saved" ? "Saved" : state === "error" ? error : ""}</span>
      </div>
    </section>
  );
}
