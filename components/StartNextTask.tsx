"use client";
import { Play } from "lucide-react";
import { useSyncExternalStore } from "react";
import { startTimer, subscribeTimer } from "@/lib/timer";

export interface NextTaskInfo {
  id: number;
  title: string;
  actualHours: number;
  target: number;
}

export default function StartNextTask({ next }: { next: NextTaskInfo | null }) {
  const running = useSyncExternalStore(subscribeTimer, () => localStorage.getItem("life-os-timer"), () => null);
  const busy = running != null;
  return (
    <button
      type="button"
      disabled={!next || busy}
      onClick={() => next && startTimer({ goalId: next.id, title: next.title, baseHours: next.actualHours, target: next.target })}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-text py-3 text-sm font-medium text-surface disabled:opacity-50"
    >
      <Play size={16} strokeWidth={1.5} fill="currentColor" />
      {!next ? "All done for today" : busy ? "Timer running" : "Start Next Task"}
    </button>
  );
}
