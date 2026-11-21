"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { carryRemainder } from "@/lib/domain/carry";
import { addDays } from "@/lib/domain/dates";
import { formatHours } from "@/lib/domain/format";
import type { Goal } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

export interface UnfinishedItem {
  goal: Goal;
  progress: number;
}

export default function CarryOrDrop({ item, weekStart }: { item: UnfinishedItem; weekStart: string }) {
  const router = useRouter();
  const { goal, progress } = item;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nextWs = addDays(weekStart, 7);
  const planned = goal.estHours;
  const doneHours = planned * progress;

  async function carry() {
    if (busy) return;
    setBusy(true);
    setError("");
    const plan = carryRemainder(goal, nextWs);
    let res;
    if ("move" in plan) {
      res = await mutate({ method: "PATCH", url: `/api/goals/${goal.id}`, body: plan.move });
    } else {
      // Create next week's remainder first: its op id is fixed, so a retry never makes a second copy.
      res = await mutate({ method: "POST", url: "/api/goals", id: plan.createNext.clientOpId, body: plan.createNext });
      if (res.ok) res = await mutate({ method: "PATCH", url: `/api/goals/${goal.id}`, body: plan.closeThis });
    }
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  async function drop() {
    if (busy || !confirm(`Drop "${goal.title}"?`)) return;
    setBusy(true);
    const res = await mutate({ method: "DELETE", url: `/api/goals/${goal.id}` });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  return (
    <li className="space-y-2 py-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{goal.title}</p>
          {planned > 0 && (
            <p className="text-xs text-muted">
              Planned {formatHours(planned)} · Done {formatHours(doneHours)} · Remaining {formatHours(planned - doneHours)}
            </p>
          )}
        </div>
        <button type="button" disabled={busy} onClick={carry} className="rounded-lg bg-text px-3 py-2 text-xs text-surface disabled:opacity-60">
          Carry{planned > 0 ? ` (${formatHours(planned - doneHours)})` : ""}
        </button>
        <button type="button" disabled={busy} onClick={drop} className="px-2 py-2 text-xs text-muted">Drop</button>
      </div>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </li>
  );
}
