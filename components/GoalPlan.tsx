"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDuration } from "@/lib/domain/format";
import { mutate } from "@/lib/mutate";

interface Sys { id: number; title: string; perWeek: number; minutes: number; enabled: boolean }
const field = "rounded-lg border border-border bg-surface px-2 py-1.5 text-base outline-none focus:border-text md:text-sm";

/** The strategy this goal was planned from, and its recurring systems. Each system can be changed or paused. */
export default function GoalPlan({ goalId, moduleName, strategy, doneWhen, metrics, systems }: {
  goalId: number; moduleName: string; strategy: { title: string; detail: string }[]; doneWhen: string[]; metrics: string[]; systems: Sys[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: "", perWeek: 2, minutes: 30 });
  const weekly = systems.filter((s) => s.enabled).reduce((t, s) => t + s.perWeek * s.minutes, 0);

  async function patch(id: number, body: Partial<Sys>) {
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/systems/${id}`, body });
    if (!res.ok) return setError(res.error);
    router.refresh();
  }
  async function add() {
    if (!draft.title.trim()) return;
    const res = await mutate({ method: "POST", url: `/api/goals/${goalId}/systems`, body: draft });
    if (!res.ok) return setError(res.error);
    setAdding(false);
    setDraft({ title: "", perWeek: 2, minutes: 30 });
    router.refresh();
  }

  return (
    <section className="space-y-s2">
      <div>
        <p className="eyebrow">The plan · {moduleName}</p>
        <h2 className="text-xl">Every week {systems.length > 0 && <span className="font-sans text-sm text-muted">{formatDuration(weekly)}</span>}</h2>
      </div>
      <ul className="divide-y divide-border rounded-xl bg-surface">
        {systems.map((s) => (
          <li key={s.id} className={`flex flex-wrap items-center gap-x-3 gap-y-2 p-s2 ${s.enabled ? "" : "opacity-60"}`}>
            <input type="checkbox" aria-label={`Keep ${s.title}`} checked={s.enabled} onChange={(e) => patch(s.id, { enabled: e.target.checked })} className="h-5 w-5" />
            <span className="min-w-0 flex-1 text-sm">{s.title}</span>
            <label className="flex items-center gap-1 text-xs text-muted"><span className="sr-only">Times a week</span>
              <select value={s.perWeek} onChange={(e) => patch(s.id, { perWeek: Number(e.target.value) })} className={field}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n}>{n}</option>)}</select> a week
            </label>
            <label className="flex items-center gap-1 text-xs text-muted"><span className="sr-only">Minutes each time</span>
              <input type="number" min="0" step="5" defaultValue={s.minutes} onBlur={(e) => { const v = Math.max(0, Math.round(Number(e.target.value) || 0)); if (v !== s.minutes) void patch(s.id, { minutes: v }); }} className={`${field} w-16`} /> min
            </label>
          </li>
        ))}
        {systems.length === 0 && <li className="p-s2 text-sm text-muted">Nothing repeats yet.</li>}
      </ul>
      {adding ? (
        <div className="flex flex-wrap items-center gap-2">
          <input aria-label="New system title" autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder="What repeats" className={`${field} min-w-0 flex-1`} />
          <select aria-label="Times a week" value={draft.perWeek} onChange={(e) => setDraft({ ...draft, perWeek: Number(e.target.value) })} className={field}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} a week</option>)}</select>
          <input aria-label="Minutes each time" type="number" min="0" step="5" value={draft.minutes} onChange={(e) => setDraft({ ...draft, minutes: Math.max(0, Math.round(Number(e.target.value) || 0)) })} className={`${field} w-16`} />
          <button type="button" onClick={add} className="rounded-full bg-text px-4 py-2 text-sm text-surface">Add</button>
        </div>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="flex items-center gap-1 text-sm text-muted underline-offset-4 hover:underline"><Plus size={14} /> Add something weekly</button>
      )}
      {error && <p role="alert" className="text-sm text-behind">{error}</p>}
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="block text-sm text-muted underline underline-offset-4">{open ? "Hide" : "Show"} the strategy</button>
      {open && (
        <div className="space-y-2 text-sm">
          <ol className="list-decimal space-y-1 pl-5">{strategy.map((s) => <li key={s.title}><span className="font-medium">{s.title}.</span> <span className="text-muted">{s.detail}</span></li>)}</ol>
          {metrics.length > 0 && <p className="text-muted"><span className="font-medium text-text">Watch:</span> {metrics.join(", ")}</p>}
          {doneWhen.length > 0 && <p className="text-muted"><span className="font-medium text-text">Done when:</span> {doneWhen.join(". Or ")}</p>}
        </div>
      )}
    </section>
  );
}
