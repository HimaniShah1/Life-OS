"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import type { LifeArea } from "@/lib/domain/types";
import NewGoal from "./NewGoal";

/** The black square plus, one tap from every screen. */
export default function QuickAddFab({ areas }: { areas: LifeArea[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="New goal"
        onClick={() => setOpen(true)}
        className="fixed bottom-20 right-4 z-30 flex h-12 w-12 items-center justify-center rounded-lg bg-text text-surface shadow-lg md:bottom-6 md:right-6"
      >
        <Plus size={24} strokeWidth={1.5} />
      </button>
      <NewGoal open={open} onClose={() => setOpen(false)} horizon="day" areas={areas} />
    </>
  );
}
