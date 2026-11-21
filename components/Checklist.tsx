"use client";
import { Check, ExternalLink, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ITEM_STATUSES, STATUS_LABEL, VERIFICATION_LABEL, type ItemStatus, type LibraryItem, type LibraryKind, type VerificationStatus } from "@/lib/domain/library";
import { mutate } from "@/lib/mutate";

const box = "min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/**
 * One list of library items. In checklist mode they are things to do or know, ticked off.
 * In resources mode each has a link, shown with its domain and whether anyone has checked it.
 */
export default function Checklist({ items, kind, topicId, mode = "checklist" }: { items: LibraryItem[]; kind: LibraryKind; topicId: number | null; mode?: "checklist" | "resources" }) {
  const router = useRouter();
  const [status, setStatus] = useState<Record<number, ItemStatus>>(() => Object.fromEntries(items.map((i) => [i.id, i.status])));
  const [ver, setVer] = useState<Record<number, VerificationStatus>>(() => Object.fromEntries(items.map((i) => [i.id, i.verificationStatus])));
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(new Set<number>());

  async function setItem(i: LibraryItem, next: ItemStatus) {
    if (pending.current.has(i.id)) return;
    pending.current.add(i.id);
    const prev = status[i.id] ?? i.status;
    setStatus((s) => ({ ...s, [i.id]: next }));
    setError("");
    const res = await mutate({ method: "PATCH", url: `/api/library/items/${i.id}`, body: { status: next } });
    pending.current.delete(i.id);
    if (!res.ok) {
      setStatus((s) => ({ ...s, [i.id]: prev }));
      return setError(res.error);
    }
    if (!res.queued) router.refresh();
  }

  async function markChecked(i: LibraryItem) {
    setVer((v) => ({ ...v, [i.id]: "manually_verified" }));
    const res = await mutate({ method: "PATCH", url: `/api/library/items/${i.id}`, body: { verificationStatus: "manually_verified" } });
    if (!res.ok) {
      setVer((v) => ({ ...v, [i.id]: i.verificationStatus }));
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
    if (!title.trim() || (mode === "resources" && !url.trim())) return;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({ method: "POST", url: "/api/library", id, body: { type: "item", kind, topicId, title, url: mode === "resources" ? url.trim() : undefined, clientOpId: id } });
    if (!res.ok) return setError(res.error);
    setTitle("");
    setUrl("");
    router.refresh();
  }

  return (
    <div className="space-y-2">
      <ul className="divide-y divide-border">
        {items.map((i) => {
          const st = status[i.id] ?? i.status;
          const done = st === "completed";
          const v = ver[i.id] ?? i.verificationStatus;
          return (
            <li key={i.id} className="flex items-center gap-3 py-2.5">
              <button type="button" role="checkbox" aria-checked={done} aria-label={`Mark ${i.title} ${done ? "not done" : "done"}`} onClick={() => setItem(i, done ? "want_to" : "completed")} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${done ? "border-text bg-text text-surface" : "border-muted"}`}>
                {done && <Check size={16} strokeWidth={2} />}
              </button>
              <div className="min-w-0 flex-1">
                {i.link ? (
                  <a href={i.link} target="_blank" rel="noopener noreferrer" className={`flex items-center gap-1.5 truncate text-[15px] ${done || st === "dropped" ? "text-muted line-through" : ""}`}>
                    <span className="truncate">{i.title}</span><ExternalLink size={13} strokeWidth={1.5} className="shrink-0 text-muted" />
                  </a>
                ) : (
                  <span className={`block truncate text-[15px] ${done || st === "dropped" ? "text-muted line-through" : ""}`}>{i.title}</span>
                )}
                {i.link && (
                  <p className="flex items-center gap-2 text-xs text-muted">
                    {i.domain}
                    <span className={v === "failed" ? "text-behind" : v === "pending" ? "" : "text-ahead"}>· {VERIFICATION_LABEL[v]}</span>
                    {(v === "pending" || v === "failed") && <button type="button" onClick={() => markChecked(i)} className="underline">I checked it</button>}
                  </p>
                )}
              </div>
              <select aria-label={`Status of ${i.title}`} value={st} onChange={(e) => setItem(i, e.target.value as ItemStatus)} className="rounded-md border border-border bg-surface px-1.5 py-1 text-xs text-muted">
                {ITEM_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
              <button type="button" aria-label={`Delete ${i.title}`} onClick={() => remove(i)} className="text-muted"><Trash2 size={14} strokeWidth={1.5} /></button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={add} className="flex flex-wrap gap-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={mode === "resources" ? "Book, article or video" : "Add a step"} aria-label="Item title" className={box} />
        {mode === "resources" && <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" aria-label="Item link" inputMode="url" className={box} />}
        <button className="rounded-full bg-text px-4 py-2 text-sm font-medium text-surface">Add</button>
      </form>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </div>
  );
}
