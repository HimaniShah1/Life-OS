"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";
import QuickSheet from "./QuickSheet";

export interface Loggable { id: number; title: string; actualMinutes: number }
const field = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-3 text-base outline-none focus:border-text md:text-sm";

/** Adds time worked to a task. The total only ever goes up by what you enter. */
export default function LogProgress({ tasks, onClose }: { tasks: Loggable[]; onClose: () => void }) {
  const router = useRouter();
  const [id, setId] = useState(String(tasks[0]?.id ?? ""));
  const [minutes, setMinutes] = useState("30");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const task = tasks.find((t) => String(t.id) === id);
    const add = Math.round(Number(minutes));
    if (!task || !(add > 0) || busy) return;
    setBusy(true);
    const res = await mutate({ method: "PATCH", url: `/api/goals/${task.id}`, body: { actualMinutes: task.actualMinutes + add } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onClose();
    router.refresh();
  }

  return (
    <QuickSheet title="Log progress" heading="What did you work on?" onClose={onClose} onSubmit={submit}>
      {tasks.length === 0 ? (
        <p className="text-sm text-muted">Nothing open for today. Add a task first, then log time against it.</p>
      ) : (
        <>
          <label className="block text-sm font-medium">Task
            <select value={id} onChange={(e) => setId(e.target.value)} className={field}>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Minutes worked
            <input type="number" inputMode="numeric" min="1" step="5" value={minutes} onChange={(e) => setMinutes(e.target.value)} className={field} />
          </label>
          {error && <p role="alert" className="text-sm text-behind">{error}</p>}
          <button disabled={busy || !(Number(minutes) > 0)} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">Add time</button>
        </>
      )}
    </QuickSheet>
  );
}
