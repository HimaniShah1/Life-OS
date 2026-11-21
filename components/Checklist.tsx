"use client";
import { Check, ExternalLink, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { LibraryItem, LibraryKind } from "@/lib/domain/library";
import { mutate } from "@/lib/mutate";

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

export default function Checklist({ items, kind, topicId }: { items: LibraryItem[]; kind: LibraryKind; topicId: number | null }) {
  const router = useRouter();
  const [done, setDone] = useState<Record<number, boolean>>(() => Object.fromEntries(items.map((i) => [i.id, i.status === "done"])));
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(new Set<number>());

  async function toggle(i: LibraryItem) {
    if (pending.current.has(i.id)) return;
    pending.current.add(i.id);
    const next = !(done[i.id] ?? i.status === "done");
    setDone((d) => ({ ...d, [i.id]: next }));
    const res = await mutate({ method: "PATCH", url: `/api/library/items/${i.id}`, body: { status: next ? "done" : "todo" } });
    pending.current.delete(i.id);
    if (!res.ok) {
      setDone((d) => ({ ...d, [i.id]: !next }));
      return setError(res.error);
    }
    if (!res.queued) router.refresh();
  }

  async function remove(i: LibraryItem) {
    const res = await mutate({ method: "DELETE", url: `/api/library/items/${i.id}` });
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({ method: "POST", url: "/api/library", id, body: { type: "item", kind, topicId, title, url: url.trim() || undefined, clientOpId: id } });
    if (!res.ok) return setError(res.error);
    setTitle("");
    setUrl("");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-border">
        {items.map((i) => {
          const isDone = done[i.id] ?? i.status === "done";
          return (
            <li key={i.id} className="flex items-center gap-3 py-2">
              <button type="button" role="checkbox" aria-checked={isDone} aria-label={`Mark ${i.title} ${isDone ? "not done" : "done"}`} onClick={() => toggle(i)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${isDone ? "border-text bg-text text-surface" : "border-muted"}`}>
                {isDone && <Check size={16} strokeWidth={2} />}
              </button>
              <span className={`min-w-0 flex-1 truncate text-[15px] ${isDone ? "text-muted line-through" : ""}`}>{i.title}</span>
              {i.link && (
                <a href={i.link} target="_blank" rel="noopener noreferrer" aria-label={`Open ${i.title}`} className="flex items-center gap-1 text-xs text-info">
                  {i.linkStatus === "unverified" && <span className="rounded bg-border px-1 text-muted">unverified</span>}
                  {host(i.link)}<ExternalLink size={14} strokeWidth={1.5} />
                </a>
              )}
              <button type="button" aria-label={`Delete ${i.title}`} onClick={() => remove(i)} className="text-muted"><Trash2 size={14} strokeWidth={1.5} /></button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add an item" aria-label="Item title" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link (optional)" aria-label="Item link" inputMode="url" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
        <button className="rounded-full bg-text px-4 py-2 text-sm font-medium text-surface">Add</button>
      </form>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </div>
  );
}
