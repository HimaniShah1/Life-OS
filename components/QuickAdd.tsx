"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getClientToday } from "@/lib/clientDate";
import { defaultDates } from "@/lib/domain/quickadd";
import type { Horizon, LifeArea } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";
import PriorityPicker from "./PriorityPicker";

const TIMES = [[15, "15m"], [30, "30m"], [60, "1h"], [120, "2h"]] as const;

/**
 * Type and press Enter. Dates come from the horizon. A day task can also take a priority, a time and a life area,
 * all optional.
 */
export default function QuickAdd({
  horizon,
  parentId,
  lifeAreaId,
  areas,
  autoFocus,
  placeholder,
  onDone,
}: {
  horizon: Horizon;
  parentId?: number | null;
  lifeAreaId?: number | null;
  areas?: LifeArea[];
  autoFocus?: boolean;
  placeholder?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [priority, setPriority] = useState(0);
  const [minutes, setMinutes] = useState(0);
  const [area, setArea] = useState("");
  const isTask = horizon === "day";
  const busy = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy.current) return;
    busy.current = true;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({
      method: "POST",
      url: "/api/goals",
      id,
      body: {
        title: t, horizon, parentId: parentId ?? null, lifeAreaId: lifeAreaId ?? (area ? Number(area) : null), clientOpId: id, ...defaultDates(horizon, getClientToday()),
        ...(priority ? { priority } : {}), ...(minutes ? { estMinutes: minutes } : {}),
      },
    });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    setTitle("");
    setPriority(0);
    setMinutes(0);
    if (!res.queued) router.refresh();
    onDone?.();
  }

  return (
    <form onSubmit={submit} className={isTask ? "space-y-2 pb-2" : "space-y-1"}>
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus={autoFocus}
        enterKeyHint="done"
        maxLength={200}
        aria-label={`New ${horizon} goal`}
        placeholder={placeholder ?? `Add a ${horizon === "day" ? "task for today" : `${horizon} goal`}, press Enter`}
        className="w-full rounded-lg border border-border bg-surface px-3 py-3 text-sm outline-none focus:border-text"
      />
      {isTask && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <PriorityPicker value={priority} onChange={setPriority} />
            <div role="group" aria-label="Time needed" className="flex flex-wrap gap-1.5">
              {TIMES.map(([n, l]) => (
                <button key={n} type="button" aria-pressed={minutes === n} onClick={() => setMinutes(minutes === n ? 0 : n)} className={`rounded-full border px-3 py-1.5 text-xs ${minutes === n ? "border-text bg-text text-surface" : "border-border text-muted"}`}>{l}</button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {areas && areas.length > 0 && (
              <select aria-label="Life area" value={area} onChange={(e) => setArea(e.target.value)} className="min-w-0 rounded-lg border border-border bg-surface px-2 py-2 text-xs text-muted">
                <option value="">No life area</option>
                {areas.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            )}
            <button disabled={!title.trim()} className="ml-auto rounded-full bg-text px-5 py-2 text-sm font-medium text-surface disabled:opacity-40">Add task</button>
          </div>
        </>
      )}
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </form>
  );
}
