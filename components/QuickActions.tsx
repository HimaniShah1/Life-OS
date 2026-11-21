"use client";
import { CalendarCheck, CheckSquare, FileText, LineChart, Target, Zap } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LifeArea } from "@/lib/domain/types";
import LogProgress, { type Loggable } from "./LogProgress";
import NewGoal from "./NewGoal";
import QuickNote from "./QuickNote";

const tile = "flex flex-col items-center justify-center gap-2 rounded-xl border border-border bg-bg/60 px-2 py-s2 text-sm text-text transition-colors hover:border-text";
type Open = null | "year" | "day" | "log" | "note";

export default function QuickActions({ areas, tasks, goals }: { areas: LifeArea[]; tasks: Loggable[]; goals: { id: number; title: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const icon = { size: 22, strokeWidth: 1.5 } as const;
  return (
    <section aria-labelledby="quick-actions" className="flex flex-col rounded-2xl bg-surface p-s2">
      <h2 id="quick-actions" className="flex items-center gap-2 text-xl"><Zap size={18} strokeWidth={1.5} /> Quick actions</h2>
      <div className="mt-s2 grid flex-1 auto-rows-fr grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <button type="button" onClick={() => setOpen("year")} className={tile}><Target {...icon} /> New goal</button>
        <button type="button" onClick={() => setOpen("day")} className={tile}><CheckSquare {...icon} /> Add task</button>
        <button type="button" onClick={() => setOpen("log")} className={tile}><LineChart {...icon} /> Log progress</button>
        <button type="button" onClick={() => router.push("/review")} className={tile}><CalendarCheck {...icon} /> Weekly review</button>
        <button type="button" onClick={() => setOpen("note")} className={tile}><FileText {...icon} /> Notes</button>
      </div>
      <NewGoal open={open === "year" || open === "day"} onClose={close} horizon={open === "day" ? "day" : "year"} areas={areas} />
      {open === "log" && <LogProgress tasks={tasks} onClose={close} />}
      {open === "note" && <QuickNote goals={goals} onClose={close} />}
    </section>
  );
}
