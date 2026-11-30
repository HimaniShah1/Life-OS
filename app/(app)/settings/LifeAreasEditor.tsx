"use client";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LifeArea } from "@/lib/domain/types";
import { useDialog } from "@/components/ConfirmDialog";
import { mutate } from "@/lib/mutate";

const icon = "flex h-8 w-8 items-center justify-center rounded-lg hover:bg-bg disabled:opacity-30";
const field = "min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm";

/** Life areas are rows. Rename, reorder, hide or add them here, with no code change. Pictures are set from the image list below. */
export default function LifeAreasEditor({ areas, thumbs }: { areas: LifeArea[]; thumbs: Record<number, React.ReactNode> }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [name, setName] = useState("");
  const [error, setError] = useState("");

  async function call(p: Parameters<typeof mutate>[0]) {
    setError("");
    const res = await mutate(p);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }
  const move = (i: number, d: -1 | 1) => {
    const ids = areas.map((a) => a.id);
    [ids[i], ids[i + d]] = [ids[i + d], ids[i]];
    return call({ method: "POST", url: "/api/life-areas/reorder", body: { ids } });
  };

  return (
    <div className="space-y-s2">
      <ul className="divide-y divide-border border-y border-border">
        {areas.map((a, i) => (
          <li key={a.id} className={`flex items-center gap-3 py-3 ${a.active ? "" : "opacity-60"}`}>
            <div className="h-12 w-12 shrink-0">{thumbs[a.id]}</div>
            <div className="min-w-0 flex-1 space-y-1">
              <input aria-label={`Name of ${a.name}`} defaultValue={a.name} className={`${field} w-full`} onBlur={(e) => e.target.value.trim() && e.target.value !== a.name && call({ method: "PATCH", url: `/api/life-areas/${a.id}`, body: { name: e.target.value } })} />
              <input aria-label={`Description of ${a.name}`} defaultValue={a.description} placeholder="What this area means to you" className={`${field} w-full text-xs`} onBlur={(e) => e.target.value !== a.description && call({ method: "PATCH", url: `/api/life-areas/${a.id}`, body: { description: e.target.value } })} />
            </div>
            <div className="grid grid-cols-2 gap-0.5 text-muted">
              <button type="button" aria-label={`Move ${a.name} up`} title="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={icon}><ArrowUp size={16} strokeWidth={1.5} /></button>
              <button type="button" aria-label={`Move ${a.name} down`} title="Move down" disabled={i === areas.length - 1} onClick={() => move(i, 1)} className={icon}><ArrowDown size={16} strokeWidth={1.5} /></button>
              <button type="button" aria-label={a.active ? `Hide ${a.name}` : `Show ${a.name}`} title={a.active ? "Hide" : "Show"} onClick={() => call({ method: "PATCH", url: `/api/life-areas/${a.id}`, body: { active: !a.active } })} className={icon}>{a.active ? <Eye size={16} strokeWidth={1.5} /> : <EyeOff size={16} strokeWidth={1.5} />}</button>
              <button type="button" aria-label={`Remove ${a.name}`} title="Remove" className={`${icon} hover:text-behind`} onClick={async () => { if (await confirm({ title: `Remove ${a.name}?`, body: "If goals use it, it is hidden instead.", confirmLabel: "Remove", danger: true })) void call({ method: "DELETE", url: `/api/life-areas/${a.id}` }); }}><Trash2 size={16} strokeWidth={1.5} /></button>
            </div>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; void call({ method: "POST", url: "/api/life-areas", body: { name } }).then(() => setName("")); }} className="flex items-center gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New life area, e.g. Tennis" aria-label="New life area" className={field} />
        <button className="flex items-center gap-1 rounded-full bg-text px-4 py-2 text-sm font-medium text-surface"><Plus size={16} strokeWidth={1.5} /> Add</button>
      </form>
      {error && <p role="alert" className="text-sm text-behind">{error}</p>}
    </div>
  );
}
