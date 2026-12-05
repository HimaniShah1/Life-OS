"use client";
import { Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { NO_LIMIT, hasRoom, refusalMessage } from "@/lib/domain/commitments";
import { formatDuration, formatMinutes } from "@/lib/domain/format";
import { label } from "@/lib/domain/dates";
import { mutate } from "@/lib/mutate";

export interface PickItem { id: number; title: string; estMinutes: number; date: string; checked: boolean }

/**
 * "Choose your N" weekly goals: the coach's pick comes pre-ticked; she can swap any of it, up to what the week has
 * earned. With no limit yet (the first week), every goal can be promised and the result sets next week's limit.
 */
export default function WeekPicker({ weekStart, limit, capacityMinutes, pool, heading }: { weekStart: string; limit: number; capacityMinutes: number; pool: PickItem[]; heading?: string }) {
  const router = useRouter();
  const [picked, setPicked] = useState<Set<number>>(() => new Set(pool.filter((p) => p.checked).map((p) => p.id)));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const unlimited = limit === NO_LIMIT;
  const minutes = pool.filter((p) => picked.has(p.id)).reduce((s, p) => s + p.estMinutes, 0);
  const over = minutes - capacityMinutes;

  function toggle(id: number) {
    setMessage("");
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (!hasRoom(limit, next.size)) { setMessage(refusalMessage(limit)); return prev; }
      else next.add(id);
      return next;
    });
  }

  async function save() {
    setBusy(true);
    const res = await mutate({ method: "PUT", url: `/api/weeks/${weekStart}`, body: { goalIds: [...picked] } });
    setBusy(false);
    if (!res.ok) return setMessage(res.error);
    if (!res.queued) router.refresh();
  }

  return (
    <section className="rounded-2xl bg-surface p-s2">
      <p className="eyebrow">Week of {label(weekStart)}</p>
      <h2 className="text-xl">{heading ?? (unlimited ? "Choose this week's goals" : `Choose your ${limit}`)}</h2>
      <p className="mt-1 text-sm text-muted">
        {unlimited
          ? "No limit yet. I don't know your pace until a week is done, so promise only what you mean to finish by Sunday. How this week ends sets next week's limit."
          : `You've earned ${limit} goal${limit === 1 ? "" : "s"}. I ticked the ones with the nearest deadlines. Swap any of them.`}
      </p>
      {pool.length === 0 ? (
        <p className="py-s1 text-sm text-muted">No weekly goals for this week yet. Add some, then choose.</p>
      ) : (
        <ul className="mt-s1 divide-y divide-border">
          {pool.map((p) => {
            const on = picked.has(p.id);
            return (
              <li key={p.id}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => toggle(p.id)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${on ? "border-text bg-text text-surface" : "border-muted"}`}>{on && <Check size={16} strokeWidth={2} />}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px]">{p.title}</span>
                  {p.estMinutes > 0 && <span className="text-xs tabular-nums text-muted">{formatMinutes(p.estMinutes)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-s1 flex flex-wrap items-center gap-x-s2 gap-y-1">
        <button type="button" onClick={save} disabled={busy} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-60">
          {busy ? "Saving" : `Promise these ${picked.size}`}
        </button>
        <span className="text-xs tabular-nums text-muted">{unlimited ? `${picked.size} chosen` : `${picked.size} of ${limit}`}{minutes > 0 && ` · ${formatDuration(minutes)} of ${formatDuration(capacityMinutes)}`}</span>
        {over > 0 && <span className="text-xs font-medium text-behind">Over by {formatDuration(over)}</span>}
      </div>
      {message && <p role="alert" className="pt-1 text-xs text-behind">{message}</p>}
    </section>
  );
}
