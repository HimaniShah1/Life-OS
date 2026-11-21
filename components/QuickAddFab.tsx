"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { Horizon } from "@/lib/domain/types";
import QuickAdd from "./QuickAdd";

const HORIZONS: Horizon[] = ["day", "week", "month", "year"];

/** The black square plus, one tap from every screen. */
export default function QuickAddFab() {
  const [open, setOpen] = useState(false);
  const [horizon, setHorizon] = useState<Horizon>("day");
  return (
    <>
      <button
        type="button"
        aria-label="Add a goal"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-lg bg-text text-surface shadow-lg md:bottom-6 md:right-6"
      >
        <Plus size={24} strokeWidth={1.5} />
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={() => setOpen(false)}>
          <div role="dialog" aria-label="Quick add" onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-s2 rounded-t-2xl bg-bg p-s3 md:rounded-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-xl">Quick add</h2>
              <button type="button" aria-label="Close" onClick={() => setOpen(false)}><X size={20} strokeWidth={1.5} /></button>
            </div>
            <div role="tablist" className="grid grid-cols-4 gap-1 rounded-lg bg-border p-1 text-sm">
              {HORIZONS.map((h) => (
                <button key={h} role="tab" aria-selected={horizon === h} onClick={() => setHorizon(h)} className={`rounded-md py-1 capitalize ${horizon === h ? "bg-surface font-medium" : "text-muted"}`}>
                  {h}
                </button>
              ))}
            </div>
            <QuickAdd key={horizon} horizon={horizon} autoFocus onDone={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
