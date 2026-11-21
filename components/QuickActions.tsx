"use client";
import { CalendarCheck, CheckSquare, History, Target } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { LifeArea } from "@/lib/domain/types";
import NewGoal from "./NewGoal";

const item = "flex items-center gap-2 rounded-full border border-border px-4 py-2 text-sm text-text transition-colors hover:border-text";

/** Secondary on purpose: small, quiet, one line. Today is the main thing on the page. */
export default function QuickActions({ areas }: { areas: LifeArea[] }) {
  const [open, setOpen] = useState<null | "year" | "day">(null);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setOpen("year")} className={item}><Target size={16} strokeWidth={1.5} /> New goal</button>
        <button type="button" onClick={() => setOpen("day")} className={item}><CheckSquare size={16} strokeWidth={1.5} /> Add task</button>
        <Link href="/review" className={item}><CalendarCheck size={16} strokeWidth={1.5} /> Weekly review</Link>
        <Link href="/history" className={item}><History size={16} strokeWidth={1.5} /> History</Link>
      </div>
      <NewGoal open={open !== null} onClose={() => setOpen(null)} horizon={open ?? "year"} areas={areas} />
    </>
  );
}
