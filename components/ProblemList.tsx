"use client";
import { Check, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";

export interface TodayList {
  listId: number;
  weekGoalId: number;
  title: string;
  current: number;
  target: number;
  leftover: number;
  problems: { number: number; topic: string; done: boolean }[];
}

/** Today's problems from a pasted list, ticked one by one. */
export default function ProblemList({ list }: { list: TodayList }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(number: number, done: boolean) {
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/lists/${list.listId}/items/${number}`, body: { done: !done } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (!res.queued) router.refresh();
  }

  return (
    <div className="border-t border-border pt-2.5">
      <Link href={`/goals/${list.weekGoalId}`} className="flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-[15px] font-medium">{list.title}</span>
        <span className="shrink-0 text-xs text-muted">
          {list.current} of {list.target} this week
          {list.leftover > 0 && <span className="text-behind"> · {list.leftover} left over</span>}
        </span>
      </Link>
      <ul className="divide-y divide-border">
        {list.problems.map((p) => (
          <li key={p.number} className="flex items-center gap-3 py-2">
            <button type="button" role="checkbox" aria-checked={p.done} aria-label={`Mark LeetCode ${p.number} ${p.done ? "not solved" : "solved"}`} onClick={() => toggle(p.number, p.done)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${p.done ? "border-text bg-text text-surface" : "border-muted"}`}>
              {p.done && <Check size={16} strokeWidth={2} />}
            </button>
            <span className={`shrink-0 text-[15px] tabular-nums ${p.done ? "text-muted line-through" : ""}`}>LeetCode {p.number}</span>
            <span className="min-w-0 flex-1 truncate text-xs text-muted">{p.topic}</span>
            <a href={`https://leetcode.com/problemset/?search=${p.number}`} target="_blank" rel="noreferrer" aria-label={`Open LeetCode ${p.number}`} className="-m-1 shrink-0 p-1 text-muted">
              <ExternalLink size={16} strokeWidth={1.5} />
            </a>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="pt-1 text-xs text-behind">{error}</p>}
    </div>
  );
}
