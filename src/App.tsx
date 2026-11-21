import { useCallback, useEffect, useMemo, useState } from "react";
import { api, type Goal, type Review } from "@/lib/api";
import { buildTree, pace, pct, type Node } from "@/lib/progress";
import { addDays, label, today, weekStart, weekEnd } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { AddGoal, GoalRow } from "@/components/GoalRow";
import { cn } from "@/lib/utils";

type Tab = "week" | "goals" | "review";

function flatten(nodes: Node[]): Node[] {
  return nodes.flatMap((n) => [n, ...flatten(n.children)]);
}

export default function App() {
  const [tab, setTab] = useState<Tab>("week");
  const [goals, setGoals] = useState<Goal[]>([]);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [err, setErr] = useState("");

  const reload = useCallback(async () => {
    try { setGoals(await api.goals()); setSettings(await api.settings()); setErr(""); }
    catch (e) { setErr(String(e)); }
  }, []);
  useEffect(() => { reload(); }, [reload]);

  const tree = useMemo(() => buildTree(goals), [goals]);
  const all = useMemo(() => flatten(tree), [tree]);
  const ws = weekStart(today());
  const capacity = Number(settings.weekly_capacity_hours ?? 10);

  return (
    <div className="mx-auto max-w-3xl p-4 sm:p-6">
      <header className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-semibold tracking-tight">My Goals</h1>
        <nav className="flex gap-1 rounded-lg border bg-card p-1">
          {(["week", "goals", "review"] as Tab[]).map((t) => (
            <button key={t} onClick={() => setTab(t)}
              className={cn("rounded-md px-3 py-1 text-sm capitalize cursor-pointer transition-colors", tab === t ? "bg-muted text-foreground font-medium" : "text-muted-foreground hover:text-foreground")}>
              {t === "week" ? "This week" : t}
            </button>
          ))}
        </nav>
      </header>
      {err && <p className="mb-3 text-sm text-destructive">{err}</p>}
      {tab === "week" && <WeekView all={all} ws={ws} capacity={capacity} reload={reload} setCapacity={async (v) => { await api.setSetting("weekly_capacity_hours", String(v)); reload(); }} />}
      {tab === "goals" && <GoalsView tree={tree} reload={reload} />}
      {tab === "review" && <ReviewView all={all} ws={ws} reload={reload} />}
    </div>
  );
}

function WeekView({ all, ws, capacity, reload, setCapacity }: {
  all: Node[]; ws: string; capacity: number; reload: () => void; setCapacity: (v: number) => void;
}) {
  const weekly = all.filter((n) => n.horizon === "week" && n.start_date === ws);
  const planned = weekly.reduce((s, n) => s + n.est_hours, 0);
  const remaining = weekly.reduce((s, n) => s + n.est_hours * (1 - n.progress), 0);
  const over = planned > capacity;
  const months = all.filter((n) => n.horizon === "month" && n.start_date <= today() && n.end_date >= today());
  const years = all.filter((n) => n.horizon === "year" && n.start_date <= today() && n.end_date >= today());
  const avg = weekly.length ? weekly.reduce((s, n) => s + n.progress, 0) / weekly.length : 0;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Week of {label(ws)} – {label(weekEnd(ws))}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div>
            <div className="flex items-center justify-between text-sm mb-1.5">
              <span>Planned <b>{planned}h</b> of
                <Input className="mx-1.5 inline-block h-7 w-16 px-2" type="number" min="1" step="0.5" defaultValue={capacity} key={capacity}
                  onBlur={(e) => Number(e.target.value) > 0 && Number(e.target.value) !== capacity && setCapacity(Number(e.target.value))} />h capacity</span>
              {over ? <Badge tone="danger">Over by {planned - capacity}h</Badge> : <Badge tone="ahead">{(capacity - planned).toFixed(1).replace(".0", "")}h free</Badge>}
            </div>
            <Progress value={Math.min(1, planned / capacity)} />
            {over && <p className="mt-1.5 text-xs text-muted-foreground">You've planned more than fits. Drop or move something to next week.</p>}
          </div>
          <div className="text-sm text-muted-foreground">Week progress {pct(avg)} · {remaining.toFixed(1).replace(".0", "")}h of planned work left</div>
          {weekly.map((n) => <GoalRow key={n.id} node={n} reload={reload} />)}
          {weekly.length === 0 && <p className="text-sm text-muted-foreground">Nothing planned yet.</p>}
          <AddGoal horizon="week" onDone={reload} />
          <p className="text-xs text-muted-foreground">To roll a weekly goal up into a monthly goal, add it from the Goals tab under that month.</p>
        </CardContent>
      </Card>

      {[...years, ...months].length > 0 && (
        <Card>
          <CardHeader><CardTitle>Am I on pace?</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {[...years, ...months].map((n) => {
              const p = pace(n);
              const d = Math.round(Math.abs(p.delta) * 100);
              return (
                <div key={n.id}>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium">{n.title}</span>
                    <Badge tone={p.status}>{p.status}</Badge>
                    <span className="text-xs text-muted-foreground">{pct(n.progress)} done vs {pct(p.expected)} of time gone{d >= 10 ? ` (${p.delta < 0 ? "-" : "+"}${d} pts)` : ""}</span>
                  </div>
                  <Progress className="mt-1.5" value={n.progress} marker={p.expected} />
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function GoalsView({ tree, reload }: { tree: Node[]; reload: () => void }) {
  return (
    <Card>
      <CardHeader><CardTitle>Goals: year → month → week</CardTitle></CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-muted-foreground">Use + on a goal to add its sub-goals. A parent's progress is the average of its sub-goals. The tick mark on each bar is how much of the period has passed.</p>
        <div className="divide-y">{tree.map((n) => <GoalRow key={n.id} node={n} reload={reload} />)}</div>
        <AddGoal horizon="year" onDone={reload} />
      </CardContent>
    </Card>
  );
}

function ReviewView({ all, ws, reload }: { all: Node[]; ws: string; reload: () => void }) {
  const [rv, setRv] = useState({ wins: "", blockers: "", next_focus: "" });
  const [saved, setSaved] = useState(false);
  const weekly = all.filter((n) => n.horizon === "week" && n.start_date === ws);
  const unfinished = weekly.filter((n) => n.progress < 1);
  const nextWs = addDays(ws, 7);

  useEffect(() => {
    api.review(ws).then((r: Review) => r && setRv({ wins: r.wins, blockers: r.blockers, next_focus: r.next_focus }));
  }, [ws]);

  async function save() { await api.saveReview(ws, rv); setSaved(true); setTimeout(() => setSaved(false), 1500); }
  async function carry(n: Node) {
    if (n.current <= 0) { // nothing done: just move it to next week
      await api.updateGoal(n.id, { start_date: nextWs, end_date: addDays(nextWs, 6) });
    } else { // partly done: close this week's part at what was done, carry the remainder
      await api.addGoal({ title: n.title, horizon: "week", parent_id: n.parent_id, start_date: nextWs, end_date: addDays(nextWs, 6),
        target: n.target - n.current, current: 0, unit: n.unit, est_hours: Math.round(n.est_hours * (1 - n.progress) * 2) / 2 });
      await api.updateGoal(n.id, { target: n.current });
    }
    reload();
  }
  async function drop(n: Node) { await api.deleteGoal(n.id); reload(); }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Weekly review · {label(ws)} – {label(weekEnd(ws))}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{weekly.length - unfinished.length} of {weekly.length} goals finished.</p>
          {unfinished.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Unfinished: carry over or drop</p>
              {unfinished.map((n) => (
                <div key={n.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">{n.title} <span className="text-muted-foreground">({pct(n.progress)})</span></span>
                  <Button size="sm" variant="outline" onClick={() => carry(n)}>Carry to next week</Button>
                  <Button size="sm" variant="ghost" onClick={() => drop(n)}>Drop</Button>
                </div>
              ))}
            </div>
          )}
          <label className="block text-sm font-medium">What went well?<Textarea className="mt-1" value={rv.wins} onChange={(e) => setRv({ ...rv, wins: e.target.value })} /></label>
          <label className="block text-sm font-medium">What got in the way?<Textarea className="mt-1" value={rv.blockers} onChange={(e) => setRv({ ...rv, blockers: e.target.value })} /></label>
          <label className="block text-sm font-medium">Main focus next week<Textarea className="mt-1" value={rv.next_focus} onChange={(e) => setRv({ ...rv, next_focus: e.target.value })} /></label>
          <Button onClick={save}>{saved ? "Saved" : "Save review"}</Button>
        </CardContent>
      </Card>
    </div>
  );
}
