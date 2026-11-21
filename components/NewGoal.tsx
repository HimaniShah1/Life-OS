"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getClientToday } from "@/lib/clientDate";
import { AREAS, AREA_LABELS, type AreaKey } from "@/lib/domain/areas";
import { defaultDates } from "@/lib/domain/quickadd";
import type { Horizon } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-3 text-base outline-none focus:border-text md:text-sm";

/** A short sheet: what, which part of life, how far out, by when. Milestones come after, on the goal page. */
export default function NewGoal({ open, onClose, horizon: startHorizon = "year" }: { open: boolean; onClose: () => void; horizon?: Horizon }) {
  if (!open) return null;
  return <Sheet key={startHorizon} onClose={onClose} startHorizon={startHorizon} />;
}

function Sheet({ onClose, startHorizon }: { onClose: () => void; startHorizon: Horizon }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [area, setArea] = useState<AreaKey>("career");
  const [horizon, setHorizon] = useState<Horizon>(startHorizon);
  const [due, setDue] = useState<string | null>(null); // null until the user picks a date
  const [error, setError] = useState("");
  const busy = useRef(false);

  const dates = defaultDates(horizon, getClientToday());
  const endDate = due ?? dates.endDate;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy.current) return;
    if (endDate < dates.startDate) return setError("The target date is before the start. Pick a later date.");
    busy.current = true;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({
      method: "POST",
      url: "/api/goals",
      id,
      body: { title: t, horizon, area, clientOpId: id, startDate: dates.startDate, endDate },
    });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    onClose();
    if (res.queued) return router.refresh();
    // Open the new goal so milestones can be added straight away.
    try {
      const all = (await (await fetch("/api/goals", { cache: "no-store" })).json()) as { id: number; title: string }[];
      const made = all.filter((g) => g.title === t).sort((a, b) => b.id - a.id)[0];
      if (made) return router.push(`/goals/${made.id}`);
    } catch { /* fall through to a refresh */ }
    router.refresh();
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <form role="dialog" aria-label="New goal" onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-dvh w-full max-w-md space-y-s3 overflow-y-auto rounded-t-2xl bg-bg p-s3 pb-s4 md:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">New goal</p>
            <h2 className="mt-1 text-2xl">What are you building?</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>

        <label className="block text-sm font-medium">
          <span className="sr-only">Goal title</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Become a backend engineer people rely on" className={input} />
        </label>

        <div className="grid grid-cols-2 gap-s2">
          <label className="block text-sm font-medium">Life area
            <select value={area} onChange={(e) => setArea(e.target.value as AreaKey)} className={input}>
              {AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Target date
            <input type="date" value={endDate} onChange={(e) => setDue(e.target.value || null)} className={input} />
          </label>
        </div>

        <div>
          <p className="text-sm font-medium">Time horizon</p>
          <div role="radiogroup" aria-label="Time horizon" className="mt-1 flex gap-s3 border-b border-border text-sm">
            {HORIZONS.map((h) => (
              <button key={h} type="button" role="radio" aria-checked={horizon === h} onClick={() => { setHorizon(h); setDue(null); }} className={`-mb-px border-b-2 pb-2 capitalize ${horizon === h ? "border-text font-medium" : "border-transparent text-muted"}`}>
                {h}
              </button>
            ))}
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-behind">{error}</p>}
        <button disabled={!title.trim()} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">Create goal</button>
      </form>
    </div>
  );
}
