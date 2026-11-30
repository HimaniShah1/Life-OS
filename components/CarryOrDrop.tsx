"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useDialog } from "./ConfirmDialog";
import { doneMinutes } from "@/lib/domain/capacity";
import { addDays } from "@/lib/domain/dates";
import { formatDuration } from "@/lib/domain/format";
import type { Goal } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

export default function CarryOrDrop({ goal, weekStart }: { goal: Goal; weekStart: string }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const nextWs = addDays(weekStart, 7);
  const done = Math.round(doneMinutes(goal));
  const remaining = Math.max(0, goal.estMinutes - done);

  async function run(body: { action: "carry"; nextWeekStart: string } | { action: "drop" }) {
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await mutate({ method: "POST", url: `/api/goals/${goal.id}/actions`, body });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }
  const drop = async () => { if (await confirm({ title: `Drop "${goal.title}"?`, body: "It stays in your history and is not carried forward.", confirmLabel: "Drop", danger: true })) void run({ action: "drop" }); };

  return (
    <li className="py-s3">
      <p className="text-[15px] font-medium">{goal.title}</p>
      <p className="mt-0.5 text-sm text-muted">
        {goal.estMinutes > 0 ? <><span className="font-medium text-text">{formatDuration(remaining)} remaining</span>{done > 0 && <> · {formatDuration(done)} done of {formatDuration(goal.estMinutes)}</>}</> : "No time estimate"}
      </p>
      <div className="mt-s2 flex items-center gap-s2">
        <button type="button" disabled={busy} onClick={() => run({ action: "carry", nextWeekStart: nextWs })} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-60">
          Carry{goal.estMinutes > 0 ? ` ${formatDuration(remaining)}` : ""} to next week
        </button>
        <button type="button" disabled={busy} onClick={drop} className="rounded-full border border-border px-5 py-2.5 text-sm text-muted disabled:opacity-60">Drop</button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-behind">{error}</p>}
    </li>
  );
}
