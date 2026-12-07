"use client";
import { PRIORITIES } from "@/lib/domain/priority";

/** High, Medium or Low. Tapping the chosen one again clears it. */
export default function PriorityPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div role="group" aria-label="Priority" className="flex flex-wrap gap-1.5">
      {PRIORITIES.map((p) => (
        <button key={p.value} type="button" aria-pressed={value === p.value} onClick={() => onChange(value === p.value ? 0 : p.value)} className={`rounded-full border px-3 py-1.5 text-xs ${value === p.value ? "border-text bg-text text-surface" : "border-border text-muted"}`}>
          {p.label}
        </button>
      ))}
    </div>
  );
}
