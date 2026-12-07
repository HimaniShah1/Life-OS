"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useDialog } from "./ConfirmDialog";
import { PRIORITIES } from "@/lib/domain/priority";
import type { Goal, Horizon, LifeArea } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

const field = "w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm";

export default function GoalEditor({ goal, areas }: { goal: Goal; areas: LifeArea[] }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    title: goal.title, description: goal.description, lifeAreaId: String(goal.lifeAreaId ?? ""), horizon: goal.horizon as Horizon,
    startDate: goal.startDate, endDate: goal.endDate, target: String(goal.target), current: String(goal.current), unit: goal.unit,
    estMinutes: String(goal.estMinutes), priority: String(goal.priority),
  });
  const [error, setError] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((s) => ({ ...s, [k]: e.target.value }));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await mutate({
      method: "PATCH",
      url: `/api/goals/${goal.id}`,
      body: {
        title: f.title, description: f.description, lifeAreaId: f.lifeAreaId ? Number(f.lifeAreaId) : null, horizon: f.horizon,
        startDate: f.startDate, endDate: f.endDate, target: Number(f.target), current: Number(f.current), unit: f.unit,
        estMinutes: Math.round(Number(f.estMinutes)), priority: Number(f.priority),
      },
    });
    if (!res.ok) return setError(res.error);
    setOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!(await confirm({ title: "Delete this goal for good?", body: "Everything under it is deleted too. To keep the history, drop it instead.", confirmLabel: "Delete", danger: true }))) return;
    const res = await mutate({ method: "DELETE", url: `/api/goals/${goal.id}` });
    if (!res.ok) return setError(res.error);
    router.push("/goals");
    router.refresh();
  }

  if (!open) return <button type="button" onClick={() => setOpen(true)} className="text-sm text-muted underline">Edit goal</button>;
  return (
    <form onSubmit={save} className="space-y-2 border-t border-border pt-s2">
      <label className="block text-xs text-muted">Title<input className={field} value={f.title} onChange={set("title")} /></label>
      <label className="block text-xs text-muted">Description<textarea rows={2} className={field} value={f.description} onChange={set("description")} /></label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs text-muted">Life area
          <select className={field} value={f.lifeAreaId} onChange={set("lifeAreaId")}>
            <option value="">None</option>
            {areas.map((a) => <option key={a.id} value={a.id}>{a.name}{a.active ? "" : " (hidden)"}</option>)}
          </select>
        </label>
        <label className="block text-xs text-muted">Level
          <select className={field} value={f.horizon} onChange={set("horizon")}>{(["year", "month", "week", "day"] as const).map((h) => <option key={h}>{h}</option>)}</select>
        </label>
        {f.horizon === "day" && (
          <label className="block text-xs text-muted">Priority
            <select className={field} value={f.priority} onChange={set("priority")}>
              <option value="0">None</option>
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </select>
          </label>
        )}
        <label className="block text-xs text-muted">Start<input type="date" className={field} value={f.startDate} onChange={set("startDate")} /></label>
        <label className="block text-xs text-muted">Target date<input type="date" className={field} value={f.endDate} onChange={set("endDate")} /></label>
        <label className="block text-xs text-muted">Done so far<input type="number" step="any" className={field} value={f.current} onChange={set("current")} /></label>
        <label className="block text-xs text-muted">Target<input type="number" step="any" min="0" className={field} value={f.target} onChange={set("target")} /></label>
        <label className="block text-xs text-muted">Unit (optional)<input className={field} value={f.unit} onChange={set("unit")} /></label>
        <label className="block text-xs text-muted">Estimated minutes<input type="number" step="5" min="0" className={field} value={f.estMinutes} onChange={set("estMinutes")} /></label>
      </div>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
      <div className="flex items-center gap-2">
        <button className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface">Save</button>
        <button type="button" onClick={() => setOpen(false)} className="px-3 py-2 text-sm text-muted">Cancel</button>
        <button type="button" onClick={remove} className="ml-auto px-3 py-2 text-sm text-behind">Delete</button>
      </div>
    </form>
  );
}
