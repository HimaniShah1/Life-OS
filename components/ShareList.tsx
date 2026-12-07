"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { DayShare } from "@/lib/domain/shares";
import { mutate } from "@/lib/mutate";

export interface ShareItem extends DayShare {
  id: number;
  title: string;
  current: number;
  target: number;
  unit: string;
  startCurrent: number;
}

/** Today's slice of each weekly goal with a number. Ticking it moves the weekly goal on by that much. */
export default function ShareList({ shares }: { shares: ShareItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function toggle(s: ShareItem) {
    if (busy != null) return;
    setBusy(s.id);
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/goals/${s.id}`, body: { current: s.done >= s.share ? s.startCurrent : s.to } });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    if (!res.queued) router.refresh();
  }

  return (
    <>
      <ul className="divide-y divide-border border-t border-border" aria-label="Today's share of this week's goals">
        {shares.map((s) => {
          const done = s.done >= s.share;
          return (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              <button type="button" role="checkbox" aria-checked={done} aria-label={`Mark today's ${s.title} ${done ? "not done" : "done"}`} onClick={() => toggle(s)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${done ? "border-text bg-text text-surface" : "border-muted"}`}>
                {done && <Check size={16} strokeWidth={2} />}
              </button>
              <Link href={`/goals/${s.id}`} className="min-w-0 flex-1">
                <span className={`block truncate text-[15px] ${done ? "text-muted line-through" : ""}`}>{s.title}</span>
                <span className="block text-xs text-muted">
                  {s.current} of {s.target} {s.unit} this week
                  {!done && s.leftover > 0 && <span className="text-behind"> · {s.leftover} left over</span>}
                </span>
              </Link>
              <span className="shrink-0 text-xs font-medium tabular-nums">{s.done > 0 && !done ? `${s.done} of ${s.share}` : s.share} today</span>
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </>
  );
}
