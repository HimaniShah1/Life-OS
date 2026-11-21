"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getClientToday } from "@/lib/clientDate";
import { defaultDates } from "@/lib/domain/quickadd";
import type { Horizon, LifeArea } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 7]] as const;
const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-3 text-base outline-none focus:border-text md:text-sm";

type Repeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";

/** A short sheet: what, which part of life, how far out, from when to when. Milestones come after, on the goal page. */
export default function NewGoal({ open, onClose, horizon: startHorizon = "year", areas }: { open: boolean; onClose: () => void; horizon?: Horizon; areas: LifeArea[] }) {
  if (!open) return null;
  return <Sheet key={startHorizon} onClose={onClose} startHorizon={startHorizon} areas={areas} />;
}

function Sheet({ onClose, startHorizon, areas }: { onClose: () => void; startHorizon: Horizon; areas: LifeArea[] }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [areaId, setAreaId] = useState(String(areas.find((a) => a.active)?.id ?? ""));
  const [horizon, setHorizon] = useState<Horizon>(startHorizon);
  const [start, setStart] = useState<string | null>(null); // null until the user picks a date
  const [due, setDue] = useState<string | null>(null);
  const [minutes, setMinutes] = useState("");
  const [repeat, setRepeat] = useState<Repeat>("none");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  const dates = defaultDates(horizon, getClientToday());
  const startDate = start ?? dates.startDate;
  const endDate = horizon === "day" ? startDate : due ?? dates.endDate;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy.current) return;
    if (endDate < startDate) return setError("The target date is before the start. Pick a later date.");
    busy.current = true;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({
      method: "POST",
      url: "/api/goals",
      id,
      body: {
        title: t, horizon, lifeAreaId: areaId ? Number(areaId) : null, clientOpId: id, startDate, endDate,
        ...(minutes ? { estMinutes: Math.round(Number(minutes)) } : {}),
        ...(horizon === "day" && repeat !== "none" ? { repeat: { frequency: repeat, weekdays: repeat === "weekdays" ? days : repeat === "weekly" ? [new Date(`${startDate}T00:00:00Z`).getUTCDay() || 7] : undefined } } : {}),
      },
    });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    onClose();
    if (res.queued || repeat !== "none") return router.refresh();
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
            <h2 className="mt-1 text-2xl">What do you want to accomplish?</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>

        <label className="block text-sm font-medium">
          <span className="sr-only">Goal title</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Become a backend engineer people rely on" className={input} />
        </label>

        <div className="grid grid-cols-2 gap-s2">
          <label className="block text-sm font-medium">Life area
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)} className={input}>
              <option value="">None</option>
              {areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <div>
            <p className="text-sm font-medium">Level</p>
            <div role="radiogroup" aria-label="Level" className="mt-3 flex gap-s2 text-sm">
              {HORIZONS.map((h) => (
                <button key={h} type="button" role="radio" aria-checked={horizon === h} onClick={() => { setHorizon(h); setStart(null); setDue(null); if (h !== "day") setRepeat("none"); }} className={`-mb-px border-b-2 pb-1 capitalize ${horizon === h ? "border-text font-medium" : "border-transparent text-muted"}`}>
                  {h}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium">Start date
            <input type="date" value={startDate} onChange={(e) => setStart(e.target.value || null)} className={input} />
          </label>
          <label className="block text-sm font-medium">Target date
            <input type="date" value={endDate} disabled={horizon === "day"} onChange={(e) => setDue(e.target.value || null)} className={`${input} disabled:opacity-50`} />
          </label>
        </div>

        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="text-sm text-muted underline underline-offset-4">{more ? "Fewer options" : "Time and repeat"}</button>
        {more && (
          <div className="space-y-s2">
            <label className="block text-sm font-medium">Estimated minutes
              <input type="number" inputMode="numeric" min="0" step="5" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="45" className={input} />
            </label>
            {horizon === "day" && (
              <div className="space-y-2">
                <label className="block text-sm font-medium">Repeat
                  <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)} className={input}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Every day</option>
                    <option value="weekdays">On chosen weekdays</option>
                    <option value="weekly">Once a week, on the start date's weekday</option>
                    <option value="monthly">Once a month, on the start date's day</option>
                  </select>
                </label>
                {repeat === "weekdays" && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Weekdays">
                    {DAYS.map(([n, d]) => (
                      <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))} className={`rounded-full border px-3 py-1.5 text-xs ${days.includes(d) ? "border-text bg-text text-surface" : "border-border text-muted"}`}>{n}</button>
                    ))}
                  </div>
                )}
                {repeat !== "none" && <p className="text-xs text-muted">Each day gets its own task, so what you finish stays in your history.</p>}
              </div>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-behind">{error}</p>}
        <button disabled={!title.trim() || (repeat === "weekdays" && days.length === 0)} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">Create goal</button>
      </form>
    </div>
  );
}
