"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { AreaKey } from "@/lib/domain/areas";
import type { Horizon } from "@/lib/domain/types";
import QuickAdd from "./QuickAdd";

/** The black square plus that opens a one-field add form in place. */
export default function AddToggle({ horizon, parentId, area, label, text }: { horizon: Horizon; parentId?: number; area?: AreaKey; label?: string; text?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={text ? "w-full" : "flex-1 pl-2"}>
      <div className={text ? "flex" : "flex justify-end"}>
        <button type="button" aria-label={open ? "Close add form" : label ?? `Add a ${horizon} goal`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={text ? "inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline" : "flex h-8 w-8 items-center justify-center rounded-lg bg-text text-surface"}>
          {open ? <X size={16} strokeWidth={1.5} /> : <Plus size={16} strokeWidth={1.5} />}
          {text && (open ? "Cancel" : text)}
        </button>
      </div>
      {open && (
        <div className="mt-2 text-left">
          <QuickAdd horizon={horizon} parentId={parentId} area={area} autoFocus onDone={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}
