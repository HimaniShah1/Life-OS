"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import type { Horizon, LifeArea } from "@/lib/domain/types";
import NewGoal from "./NewGoal";

export default function NewGoalButton({ horizon, areas }: { horizon: Horizon; areas: LifeArea[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="inline-flex items-center gap-1.5 rounded-full bg-text px-4 py-2 text-sm font-medium text-surface">
        <Plus size={16} strokeWidth={1.5} /> New goal
      </button>
      <NewGoal open={open} onClose={() => setOpen(false)} horizon={horizon} areas={areas} />
    </>
  );
}
