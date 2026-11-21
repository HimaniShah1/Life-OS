"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { mutate } from "@/lib/mutate";
import QuickSheet from "./QuickSheet";

const field = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-3 text-base outline-none focus:border-text md:text-sm";

/** Write to a goal's note without leaving Home. Loads what is already there so nothing is overwritten. */
export default function QuickNote({ goals, onClose }: { goals: { id: number; title: string }[]; onClose: () => void }) {
  const router = useRouter();
  const [id, setId] = useState(String(goals[0]?.id ?? ""));
  const [body, setBody] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let stale = false;
    setLoaded(false);
    fetch(`/api/notes?ownerId=${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { body?: string }) => { if (!stale) { setBody(d.body ?? ""); setLoaded(true); } })
      .catch(() => { if (!stale) setLoaded(true); });
    return () => { stale = true; };
  }, [id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!id || !loaded) return;
    const res = await mutate({ method: "POST", url: "/api/notes", body: { ownerType: "goal", ownerId: Number(id), body } });
    if (!res.ok) return setError(res.error);
    onClose();
    router.refresh();
  }

  return (
    <QuickSheet title="Notes" heading="Write it down" onClose={onClose} onSubmit={submit}>
      {goals.length === 0 ? (
        <p className="text-sm text-muted">Create a goal first. Notes live on a goal.</p>
      ) : (
        <>
          <label className="block text-sm font-medium">Goal
            <select value={id} onChange={(e) => setId(e.target.value)} className={field}>
              {goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium"><span className="sr-only">Note</span>
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} disabled={!loaded} placeholder="What did you notice?" className={field} />
          </label>
          {error && <p role="alert" className="text-sm text-behind">{error}</p>}
          <button disabled={!loaded} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">Save note</button>
        </>
      )}
    </QuickSheet>
  );
}
