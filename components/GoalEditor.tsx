"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { AREAS, AREA_LABELS, type AreaKey } from "@/lib/domain/areas";
import type { Goal, Horizon } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

export default function GoalEditor({ goal }: { goal: Goal }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    title: goal.title, area: goal.area as AreaKey, horizon: goal.horizon as Horizon, startDate: goal.startDate, endDate: goal.endDate,
    target: String(goal.target), current: String(goal.current), unit: goal.unit, estHours: String(goal.estHours),
  });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await mutate({
      method: "PATCH",
      url: `/api/goals/${goal.id}`,
      body: { ...f, target: Number(f.target), current: Number(f.current), estHours: Number(f.estHours) },
    });
    if (!res.ok) return setError(res.error);
    setOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!confirm("Delete this goal and everything under it?")) return;
    const res = await mutate({ method: "DELETE", url: `/api/goals/${goal.id}` });
    if (!res.ok) return setError(res.error);
    router.push("/goals");
    router.refresh();
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-sm text-muted underline">Edit goal</button>;
  return (
    <form onSubmit={save} className="space-y-2 rounded-2xl bg-surface p-s2 shadow-sm">
      <label className="block text-xs text-muted">Title<input className={field} value={f.title} onChange={set("title")} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-muted">Area
          <select className={field} value={f.area} onChange={set("area")}>{AREAS.map((a) => <option key={a} value={a}>{AREA_LABELS[a]}</option>)}</select>
        </label>
        <label className="block text-xs text-muted">Horizon
          <select className={field} value={f.horizon} onChange={set("horizon")}>{(["year", "month", "week", "day"] as const).map((h) => <option key={h}>{h}</option>)}</select>
        </label>
        <label className="block text-xs text-muted">Start<input type="date" className={field} value={f.startDate} onChange={set("startDate")} /></label>
        <label className="block text-xs text-muted">End<input type="date" className={field} value={f.endDate} onChange={set("endDate")} /></label>
        <label className="block text-xs text-muted">Done so far<input type="number" step="any" className={field} value={f.current} onChange={set("current")} /></label>
        <label className="block text-xs text-muted">Target<input type="number" step="any" min="0" className={field} value={f.target} onChange={set("target")} /></label>
        <label className="block text-xs text-muted">Unit (optional)<input className={field} value={f.unit} onChange={set("unit")} /></label>
        <label className="block text-xs text-muted">Estimated hours<input type="number" step="any" min="0" className={field} value={f.estHours} onChange={set("estHours")} /></label>
      </div>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
      <div className="flex items-center gap-2">
        <button className="rounded-lg bg-text px-4 py-2 text-sm text-surface">Save</button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-2 text-sm text-muted">Cancel</button>
        <button type="button" onClick={remove} className="ml-auto px-3 py-2 text-sm text-behind">Delete</button>
      </div>
    </form>
  );
}
