import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import GoalEditor from "@/components/GoalEditor";
import PaceBadge from "@/components/PaceBadge";
import PhotoSlot from "@/components/PhotoSlot";
import ProgressControl from "@/components/ProgressControl";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { AREA_LABELS, defaultSlotFor } from "@/lib/domain/areas";
import { label } from "@/lib/domain/dates";
import { formatMinutes } from "@/lib/domain/format";
import { buildTree, gapSentence, pace } from "@/lib/domain/progress";
import { childHorizon, isDone, nextAction } from "@/lib/domain/tasks";
import type { GoalNode } from "@/lib/domain/types";
import { getToday } from "@/lib/today";
import { notFound } from "next/navigation";
import NoteSection from "@/components/NoteSection";

const find = (nodes: GoalNode[], id: number): GoalNode | null => {
  for (const n of nodes) {
    if (n.id === id) return n;
    const hit = find(n.children, id);
    if (hit) return hit;
  }
  return null;
};

export default async function GoalDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const today = await getToday();
  const goals = await listGoals(getDb());
  const node = find(buildTree(goals), id);
  if (!node) notFound();

  const p = pace(node, today);
  const next = nextAction(node);
  const measurable = node.children.length === 0 && (node.target > 1 || node.unit !== "");
  const doneCount = node.children.filter((c) => c.progress >= 1).length;
  const year = node.endDate.slice(0, 4);

  return (
    <main className="mx-auto max-w-2xl space-y-s3 p-s2 md:p-s4">
      <Link href="/goals" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} strokeWidth={1.5} /> Goals</Link>
      <PhotoSlot slot={defaultSlotFor(node.area)} editable className="aspect-[16/7] rounded-2xl" />
      <header className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{AREA_LABELS[node.area] ?? node.area}</p>
        <h1 className="text-3xl leading-tight">{node.title}</h1>
        <p className="text-sm text-muted">{year} {node.horizon === "year" ? "Goal" : node.horizon} · {label(node.startDate)} to {label(node.endDate)}</p>
      </header>

      <section className="grid grid-cols-2 gap-s2 rounded-2xl bg-surface p-s2 shadow-sm">
        <div><p className="text-xs text-muted">Progress</p><p className="text-2xl font-semibold">{Math.round(node.progress * 100)}%</p></div>
        <div><p className="text-xs text-muted">Time elapsed</p><p className="text-2xl font-semibold">{Math.round(p.expected * 100)}%</p></div>
        <div className="col-span-2 space-y-2">
          <div className="relative h-1.5 rounded-full bg-border">
            <div className="h-full rounded-full bg-text" style={{ width: `${Math.round(node.progress * 100)}%` }} />
            <div className="absolute -top-1 h-3.5 w-0.5 bg-muted" style={{ left: `${Math.round(p.expected * 100)}%` }} aria-hidden />
          </div>
          <PaceBadge status={p.status} delta={p.delta} />
        </div>
      </section>

      <p className={`rounded-xl px-4 py-3 text-sm ${p.status === "behind" ? "bg-behind/10 text-behind" : p.status === "ahead" ? "bg-ahead/10 text-ahead" : "bg-info/10 text-info"}`}>
        {gapSentence(p.status, p.delta)}
      </p>

      {measurable && (
        <section className="space-y-2"><h2 className="text-lg">Update progress</h2><ProgressControl id={node.id} current={node.current} target={node.target} unit={node.unit} /></section>
      )}
      {node.children.length === 0 && !measurable && (
        <section className="space-y-2"><h2 className="text-lg">Status</h2>
          <TaskList tasks={[{ id: node.id, title: isDone(node) ? "Done" : "Mark as done", estHours: node.estHours, target: node.target, done: isDone(node) }]} />
        </section>
      )}

      {node.children.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg">Next action</h2>
          {next ? (
            <div className="space-y-2 rounded-2xl bg-surface p-s2 shadow-sm">
              <Link href={`/goals/${next.id}`} className="block text-sm font-medium">{next.title}</Link>
              {next.estHours > 0 && <p className="text-xs text-muted">{formatMinutes(next.estHours)}</p>}
              <StartNextTask next={{ id: next.id, title: next.title, actualHours: next.actualHours, target: next.target }} />
            </div>
          ) : (
            <p className="text-sm text-muted">Everything under this goal is done.</p>
          )}
        </section>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-lg">Milestones {node.children.length > 0 && <span className="font-sans text-sm text-muted">{doneCount}/{node.children.length}</span>}</h2>
          <AddToggle horizon={childHorizon(node.horizon)} parentId={node.id} area={node.area} label="Add a milestone" />
        </div>
        {node.children.length === 0 ? (
          <p className="text-sm text-muted">No milestones yet. Break this into one small step.</p>
        ) : (
          <div className="rounded-2xl bg-surface p-s2 shadow-sm">
            <TaskList key={node.children.map((c) => `${c.id}:${c.progress >= 1}`).join()} tasks={node.children.map((c) => ({ id: c.id, title: c.title, estHours: c.estHours, target: c.target, done: c.progress >= 1 }))} />
          </div>
        )}
      </section>

      <NoteSection owner={{ type: "goal", id: node.id }} />
      <GoalEditor goal={node} />
    </main>
  );
}
