"use client";
import { Plus, X } from "lucide-react";
import { useState } from "react";
import QuickAdd from "@/components/QuickAdd";

export default function AddTask() {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex-1 pl-2">
      <div className="flex justify-end">
        <button type="button" aria-label={open ? "Close add task" : "Add a task for today"} onClick={() => setOpen((o) => !o)} className="flex h-8 w-8 items-center justify-center rounded-lg bg-text text-surface">
          {open ? <X size={16} strokeWidth={1.5} /> : <Plus size={16} strokeWidth={1.5} />}
        </button>
      </div>
      {open && <div className="fixed inset-x-0 bottom-20 z-30 px-s2 md:static md:mt-2 md:px-0"><QuickAdd horizon="day" autoFocus onDone={() => setOpen(false)} /></div>}
    </div>
  );
}
