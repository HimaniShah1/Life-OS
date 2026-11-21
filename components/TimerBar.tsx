"use client";
import { Check, Square } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { mutate } from "@/lib/mutate";
import { getTimer, stopTimer, subscribeTimer, type RunningTimer } from "@/lib/timer";

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`;
};

export default function TimerBar() {
  const router = useRouter();
  const raw = useSyncExternalStore(subscribeTimer, () => localStorage.getItem("life-os-timer"), () => null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  useEffect(() => {
    if (!raw) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [raw]);
  const t: RunningTimer | null = raw ? getTimer() : null;
  if (!t) return null;

  async function stop(complete: boolean) {
    const target = t?.target ?? 1;
    const r = stopTimer();
    if (!r) return;
    const res = await mutate({
      method: "PATCH",
      url: `/api/goals/${r.goalId}`,
      body: complete ? { actualHours: r.actualHours, current: target } : { actualHours: r.actualHours },
    });
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  return (
    <div role="status" className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-xl items-center gap-3 rounded-xl bg-text p-3 text-surface shadow-lg md:bottom-6">
      <div className="min-w-0 flex-1">
        <Link href={`/goals/${t.goalId}`} className="block truncate text-sm font-medium">{t.title}</Link>
        <p className="font-mono text-xs text-white/70">{clock(now - t.startedAt)}{error && <span className="ml-2 text-red-300">{error}</span>}</p>
      </div>
      <button type="button" onClick={() => stop(true)} className="flex items-center gap-1 rounded-lg bg-white/15 px-3 py-2 text-xs"><Check size={14} /> Done</button>
      <button type="button" onClick={() => stop(false)} className="flex items-center gap-1 rounded-lg bg-white/15 px-3 py-2 text-xs"><Square size={14} /> Stop</button>
    </div>
  );
}
