import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api, type Goal, type Horizon } from "@/lib/api";
import { type Node, pace, pct } from "@/lib/progress";
import { label, today, weekStart, weekEnd, monthRange, yearRange } from "@/lib/dates";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";

const CHILD: Record<Horizon, Horizon | null> = { year: "month", month: "week", week: null };

export function rangeFor(h: Horizon, on = today()) {
  if (h === "week") return { start: weekStart(on), end: weekEnd(on) };
  if (h === "month") return monthRange(on);
  return yearRange(on);
}

export function AddGoal({ horizon, parent, onDone, defaultDate }: {
  horizon: Horizon; parent?: Node; onDone: () => void; defaultDate?: string;
}) {
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("1");
  const [unit, setUnit] = useState("");
  const [hours, setHours] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    let { start, end } = rangeFor(horizon, defaultDate);
    if (parent) { // keep child inside parent's range
      if (start < parent.start_date) start = parent.start_date;
      if (end > parent.end_date) end = parent.end_date;
    }
    await api.addGoal({
      title, horizon, parent_id: parent?.id ?? null, start_date: start, end_date: end,
      target: Number(target) || 1, unit, est_hours: Number(hours) || 0,
    });
    setTitle(""); setTarget("1"); setUnit(""); setHours(""); setBusy(false);
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2 items-center">
      <Input className="flex-1 min-w-48" placeholder={`New ${horizon} goal`} value={title} onChange={(e) => setTitle(e.target.value)} />
      <Input className="w-20" type="number" min="1" step="any" title="Target (1 = simple checkbox)" value={target} onChange={(e) => setTarget(e.target.value)} />
      <Input className="w-24" placeholder="unit" value={unit} onChange={(e) => setUnit(e.target.value)} />
      {horizon === "week" && (
        <Input className="w-24" type="number" min="0" step="0.5" placeholder="hours" title="Estimated hours" value={hours} onChange={(e) => setHours(e.target.value)} />
      )}
      <Button disabled={busy} size="sm"><Plus size={14} />Add</Button>
    </form>
  );
}

export function GoalRow({ node, reload, depth = 0, showChildren = true }: {
  node: Node; reload: () => void; depth?: number; showChildren?: boolean;
}) {
  const [adding, setAdding] = useState(false);
  const p = pace(node);
  const leaf = node.children.length === 0;
  const checkbox = node.target === 1 && !node.unit;
  const childH = CHILD[node.horizon];

  async function setCurrent(v: number) {
    await api.updateGoal(node.id, { current: Math.max(0, v) });
    reload();
  }
  async function remove() {
    const n = node.children.length;
    if (confirm(n ? `Delete "${node.title}" and its ${n} sub-goal(s)?` : `Delete "${node.title}"?`)) {
      await api.deleteGoal(node.id);
      reload();
    }
  }

  return (
    <div style={{ marginLeft: depth * 16 }} className="py-2">
      <div className="flex items-center gap-2">
        {leaf && checkbox && (
          <input type="checkbox" className="h-4 w-4" checked={node.current >= 1} onChange={(e) => setCurrent(e.target.checked ? 1 : 0)} />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={node.progress >= 1 ? "line-through text-muted-foreground" : "font-medium"}>{node.title}</span>
            <span className="text-xs text-muted-foreground">{label(node.start_date)} – {label(node.end_date)}</span>
            {node.horizon === "week" && node.est_hours > 0 && <Badge>{node.est_hours}h</Badge>}
            <Badge tone={p.status}>{p.status === "not-started" ? "upcoming" : p.status}</Badge>
          </div>
          <div className="mt-1.5 flex items-center gap-3">
            <Progress value={node.progress} marker={p.status === "not-started" ? undefined : p.expected} className="max-w-xs" />
            <span className="text-xs tabular-nums text-muted-foreground w-10">{pct(node.progress)}</span>
            {leaf && !checkbox && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Input className="h-7 w-16 px-2" type="number" step="any" defaultValue={node.current} key={node.current}
                  onBlur={(e) => Number(e.target.value) !== node.current && setCurrent(Number(e.target.value))} />
                / {node.target} {node.unit}
              </span>
            )}
          </div>
        </div>
        {childH && <Button variant="ghost" size="icon" title={`Add ${childH} goal`} onClick={() => setAdding(!adding)}><Plus size={14} /></Button>}
        <Button variant="destructive" size="icon" title="Delete" onClick={remove}><Trash2 size={14} /></Button>
      </div>
      {adding && childH && (
        <div className="mt-2 ml-4"><AddGoal horizon={childH} parent={node} onDone={() => { setAdding(false); reload(); }} /></div>
      )}
      {showChildren && node.children.map((c) => <GoalRow key={c.id} node={c} reload={reload} depth={depth + 1} />)}
    </div>
  );
}

export type { Goal };
