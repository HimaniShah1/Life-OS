"use client";
import { useEffect, useState } from "react";
import { formatMinutes } from "@/lib/domain/format";
import { getQueue } from "@/lib/offline/queue";

interface Draft { id: string; title: string; estMinutes: number }

/** Tasks added while offline, shown at once from the local queue until the Worker has stored them. */
export default function PendingTasks({ date }: { date: string }) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  useEffect(() => {
    const q = getQueue();
    const load = async () => {
      const ops = await q.pending();
      setDrafts(
        ops
          .filter((o) => o.method === "POST" && o.url === "/api/goals" && isTask(o.body, date))
          .map((o) => ({ id: o.id, title: (o.body as { title: string }).title, estMinutes: Number((o.body as { estMinutes?: number }).estMinutes ?? 0) })),
      );
    };
    const unsub = q.subscribe(() => void load());
    return unsub;
  }, [date]);

  if (!drafts.length) return null;
  return (
    <ul className="divide-y divide-border" aria-label="Saved on this device">
      {drafts.map((d) => (
        <li key={d.id} className="flex items-center gap-3 py-2.5 text-[15px]">
          <span className="h-6 w-6 shrink-0 rounded-md border border-dashed border-muted" aria-hidden />
          <span className="min-w-0 flex-1 truncate">{d.title}</span>
          <span className="text-xs text-muted">{d.estMinutes > 0 ? `${formatMinutes(d.estMinutes)} · ` : ""}waiting to sync</span>
        </li>
      ))}
    </ul>
  );
}

function isTask(b: unknown, date: string): boolean {
  const o = b as { horizon?: string; startDate?: string; title?: unknown; repeat?: unknown } | null;
  return !!o && o.horizon === "day" && o.startDate === date && typeof o.title === "string" && !o.repeat;
}
