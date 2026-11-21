"use client";
import { Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";

/** For a measurable leaf goal (target above 1 or with a unit): nudge the number done. */
export default function ProgressControl({ id, current, target, unit }: { id: number; current: number; target: number; unit: string }) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [error, setError] = useState("");
  async function set(next: number) {
    const v = Math.max(0, next);
    const prev = value;
    setValue(v);
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/goals/${id}`, body: { current: v } });
    if (!res.ok) {
      setValue(prev);
      return setError(res.error);
    }
    if (!res.queued) router.refresh();
  }
  const step = target >= 20 ? Math.max(1, Math.round(target / 20)) : 1;
  return (
    <div>
      <div className="flex items-center gap-3">
        <button type="button" aria-label="Decrease" onClick={() => set(value - step)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface"><Minus size={16} strokeWidth={1.5} /></button>
        <p className="min-w-24 text-center text-lg font-semibold tabular-nums">{value} / {target} {unit}</p>
        <button type="button" aria-label="Increase" onClick={() => set(value + step)} className="flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface"><Plus size={16} strokeWidth={1.5} /></button>
      </div>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </div>
  );
}
