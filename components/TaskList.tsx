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
}

export default function TaskList({ tasks, compact = false }: { tasks: TaskItem[]; compact?: boolean }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<number, boolean>>(() => Object.fromEntries(tasks.map((t) => [t.id, t.done])));
  const [error, setError] = useState("");
  const pending = useRef(new Set<number>());

  async function toggle(t: TaskItem) {
    if (pending.current.has(t.id)) return; // a double tap is one tick
    pending.current.add(t.id);
    const next = !(done[t.id] ?? t.done);
    setDone((d) => ({ ...d, [t.id]: next }));
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/goals/${t.id}`, body: { status: next ? "completed" : "planned" } });
    pending.current.delete(t.id);
    if (!res.ok) {
      setDone((d) => ({ ...d, [t.id]: !next }));
      return setError(res.error);
    }
    if (!res.queued) router.refresh();
  }

  if (!tasks.length) return <p className="py-s1 text-sm text-muted">Nothing planned for today. Add one small step.</p>;
  return (
    <>
      <ul className="divide-y divide-border">
        {tasks.map((t) => {
          const isDone = done[t.id] ?? t.done;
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
              <Link href={`/goals/${t.id}`} className={`min-w-0 flex-1 truncate text-[15px] ${isDone ? "text-muted line-through" : ""}`}>
                {t.title}
              </Link>
              {t.estMinutes > 0 && <span className="text-xs tabular-nums text-muted">{formatMinutes(t.estMinutes)}</span>}
            </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </>
  );
}
