"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";
import { useDialog } from "./ConfirmDialog";

export interface PlanSummary {
  id: number;
  solved: number;
  total: number;
  perWeek: number;
  finish: string | null;
  basis: "plan" | "pace" | null;
  topics: { topic: string; solved: number; total: number }[];
  /** The list as text, so it can be edited and pasted again. */
  text: string;
}

/** Paste a list of problems onto a goal; after that, progress by topic and when it will be done. */
export default function ProblemPlan({ goalId, summary, weekly }: { goalId: number; summary: PlanSummary | null; weekly: number }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(summary?.text ?? "");
  const [perWeek, setPerWeek] = useState(String(summary?.perWeek ?? weekly));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    const res = await mutate({ method: "POST", url: "/api/lists", body: { goalId, text, ...(Number(perWeek) > 0 ? { perWeek: Math.round(Number(perWeek)) } : {}) } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setOpen(false);
    router.refresh();
  }

  async function remove() {
    if (!summary || !(await confirm({ title: "Remove this problem list?", body: "The list and which problems you solved are deleted. Your weekly goals stay.", confirmLabel: "Remove", danger: true }))) return;
    const res = await mutate({ method: "DELETE", url: `/api/lists/${summary.id}` });
    if (!res.ok) return setError(res.error);
    setText("");
    router.refresh();
  }

  const field = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-text";
  return (
    <section className="space-y-2">
      <p className="eyebrow">Problem list</p>
      {summary && (
        <>
          <h2 className="text-xl">{summary.solved} of {summary.total} solved</h2>
          {summary.finish && <p className="text-sm text-muted">Finishes around {summary.finish}, {summary.basis === "pace" ? "at your pace so far" : `if you do ${summary.perWeek} a week (an estimate until there is a week of results)`}.</p>}
          <ul className="divide-y divide-border text-sm">
            {summary.topics.map((t) => (
              <li key={t.topic} className="flex justify-between gap-2 py-1.5">
                <span className={`min-w-0 truncate ${t.solved === t.total ? "text-muted line-through" : ""}`}>{t.topic}</span>
                <span className="shrink-0 tabular-nums text-muted">{t.solved}/{t.total}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {open ? (
        <form onSubmit={save} className="space-y-2">
          <label className="block text-xs text-muted">One topic per line, then the problem numbers
            <textarea autoFocus rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Sliding Window: 3, 76, 209\nTwo Pointers: 11, 15, 16"} className={field} />
          </label>
          <label className="block text-xs text-muted">Problems a week
            <input type="number" inputMode="numeric" min="1" value={perWeek} onChange={(e) => setPerWeek(e.target.value)} className={field} />
          </label>
          {error && <p role="alert" className="text-xs text-behind">{error}</p>}
          <div className="flex gap-2">
            <button disabled={!text.trim() || busy} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-40">Save list</button>
            <button type="button" onClick={() => setOpen(false)} className="px-3 py-2 text-sm text-muted">Cancel</button>
          </div>
        </form>
      ) : (
        <div className="flex gap-s2 text-sm">
          <button type="button" onClick={() => setOpen(true)} className="font-medium underline underline-offset-4">{summary ? "Edit list" : "Paste a problem list"}</button>
          {summary && <button type="button" onClick={remove} className="text-behind">Remove list</button>}
        </div>
      )}
    </section>
  );
}
