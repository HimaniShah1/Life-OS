"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import type { Horizon, LifeArea } from "@/lib/domain/types";
import QuickAdd from "./QuickAdd";

/**
 * The black square plus that opens an add form in place. It renders the button and the form as siblings,
 * so in a wrapping header row the button stays level with the heading and the form takes a full row below.
 */
export default function AddToggle({ horizon, parentId, lifeAreaId, areas, label, text }: { horizon: Horizon; parentId?: number; lifeAreaId?: number | null; areas?: LifeArea[]; label?: string; text?: string }) {
  const [open, setOpen] = useState(false);
  const button = (
    <button type="button" aria-label={open ? "Close add form" : label ?? `Add a ${horizon} goal`} aria-expanded={open} onClick={() => setOpen((o) => !o)} className={text ? "inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline" : "ml-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-text text-surface"}>
      {open ? <X size={16} strokeWidth={1.5} /> : <Plus size={16} strokeWidth={1.5} />}
      {text && (open ? "Cancel" : text)}
    </button>
  );
  const form = open && (
    <div className="w-full basis-full text-left">
      <QuickAdd horizon={horizon} parentId={parentId} lifeAreaId={lifeAreaId} areas={areas} autoFocus onDone={() => setOpen(false)} />
    </div>
  );
  return text ? <div className="w-full space-y-2"><div className="flex">{button}</div>{form}</div> : <>{button}{form}</>;
}
