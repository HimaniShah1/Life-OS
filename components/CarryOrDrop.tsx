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

  const remaining = planned - doneHours;
  return (
    <li className="py-s3">
      <p className="text-[15px] font-medium">{goal.title}</p>
      <p className="mt-0.5 text-sm text-muted">
        {planned > 0 ? <><span className="font-medium text-text">{formatHours(remaining)} remaining</span>{doneHours > 0 && <> · {formatHours(doneHours)} done of {formatHours(planned)}</>}</> : progress > 0 ? `${Math.round(progress * 100)}% done` : "Not started"}
      </p>
      <div className="mt-s2 flex items-center gap-s2">
        <button type="button" disabled={busy} onClick={carry} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-60">
          Carry{planned > 0 ? ` ${formatHours(remaining)}` : ""} to next week
        </button>
        <button type="button" disabled={busy} onClick={drop} className="rounded-full border border-border px-5 py-2.5 text-sm text-muted disabled:opacity-60">Drop</button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-behind">{error}</p>}
    </li>
  );
}
