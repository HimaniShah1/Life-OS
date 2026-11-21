"use client";
import { Play } from "lucide-react";
import { useSyncExternalStore } from "react";
import { mutate } from "@/lib/mutate";
import { startTimer, subscribeTimer } from "@/lib/timer";

export interface NextTaskInfo {
  id: number;
  title: string;
  actualMinutes: number;
  target: number;
}

export default function StartNextTask({ next, label = "Start", className = "" }: { next: NextTaskInfo | null; label?: string; className?: string }) {
  const running = useSyncExternalStore(subscribeTimer, () => localStorage.getItem("life-os-timer"), () => null);
  const busy = running != null;
  return (
    <button
      type="button"
      disabled={!next || busy}
      onClick={() => {
        if (!next) return;
        startTimer({ goalId: next.id, title: next.title, baseMinutes: next.actualMinutes, target: next.target });
        void mutate({ method: "POST", url: `/api/goals/${next.id}/actions`, body: { action: "start" } });
      }}
      className={`flex items-center justify-center gap-2 rounded-full bg-text px-6 py-3 text-sm font-medium text-surface disabled:opacity-50 ${className}`}
    >
      <Play size={14} strokeWidth={1.5} fill="currentColor" />
      {!next ? "All done for today" : busy ? "Timer running" : label}
    </button>
  );
}
