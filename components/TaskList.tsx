"use client";
import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { formatMinutes } from "@/lib/domain/format";
import { mutate } from "@/lib/mutate";

export interface TaskItem {
  id: number;
  title: string;
  estMinutes: number;
  target: number;
  done: boolean;
  /** Marked "not done" at the evening check-in. */
  skipped?: boolean;
}

/**
 * Today's tasks. `notDone` adds the evening check-in answer for each promise; `promote` adds "Make it a promise"
 * for tasks that are not promised this week.
 */
export default function TaskList({ tasks, compact = false, notDone = false, promote = false, empty }: { tasks: TaskItem[]; compact?: boolean; notDone?: boolean; promote?: boolean; empty?: string }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<number, boolean>>(() => Object.fromEntries(tasks.map((t) => [t.id, t.done])));
  const [skipped, setSkipped] = useState<Record<number, boolean>>(() => Object.fromEntries(tasks.map((t) => [t.id, !!t.skipped])));
  const [error, setError] = useState("");
  const pending = useRef(new Set<number>());

  async function toggle(t: TaskItem) {
    if (pending.current.has(t.id)) return; // a double tap is one tick
    pending.current.add(t.id);
    const next = !(done[t.id] ?? t.done);
    setDone((d) => ({ ...d, [t.id]: next }));
    setSkipped((x) => ({ ...x, [t.id]: false }));
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/goals/${t.id}`, body: { status: next ? "completed" : "planned" } });
    pending.current.delete(t.id);
    if (!res.ok) {
      setDone((d) => ({ ...d, [t.id]: !next }));
      return setError(res.error);
    }
    if (!res.queued) router.refresh();
  }

  /** One server action that changes how the list reads, then a refresh. */
  async function act(t: TaskItem, url: string, body: unknown, onOk: () => void) {
    if (pending.current.has(t.id)) return;
    pending.current.add(t.id);
    setError("");
    const res = await mutate({ method: "POST", url, body });
    pending.current.delete(t.id);
    if (!res.ok) return setError(res.error);
    onOk();
    if (!res.queued) router.refresh();
  }
  const markNotDone = (t: TaskItem) => act(t, `/api/goals/${t.id}/actions`, { action: "skip" }, () => setSkipped((x) => ({ ...x, [t.id]: true })));
  const makePromise = (t: TaskItem) => act(t, "/api/commitments", { goalId: t.id }, () => {});

  if (!tasks.length) return <p className="py-s1 text-sm text-muted">{empty ?? "Nothing planned for today. Add one small step."}</p>;
  return (
    <>
      <ul className="divide-y divide-border">
        {tasks.map((t) => {
          const isDone = done[t.id] ?? t.done;
          const isSkipped = !isDone && (skipped[t.id] ?? false);
          return (
            <li key={t.id} className={`flex items-center gap-3 ${compact ? "py-2.5" : "py-3.5"}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isDone}
                aria-label={`Mark ${t.title} ${isDone ? "not done" : "done"}`}
                onClick={() => toggle(t)}
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${isDone ? "border-text bg-text text-surface" : "border-muted"}`}
              >
                {isDone && <Check size={16} strokeWidth={2} />}
              </button>
              <Link href={`/goals/${t.id}`} className={`min-w-0 flex-1 truncate text-[15px] ${isDone || isSkipped ? "text-muted line-through" : ""}`}>
                {t.title}
              </Link>
              {t.estMinutes > 0 && <span className="text-xs tabular-nums text-muted">{formatMinutes(t.estMinutes)}</span>}
              {notDone && isSkipped && <span className="text-xs font-medium text-behind">Not done</span>}
              {notDone && !isDone && !isSkipped && (
                <button type="button" onClick={() => markNotDone(t)} className="rounded-full border border-border px-2.5 py-1 text-xs text-muted">Not done</button>
              )}
              {promote && !isDone && (
                <button type="button" onClick={() => makePromise(t)} className="rounded-full border border-border px-2.5 py-1 text-xs">Make it a promise</button>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </>
  );
}
