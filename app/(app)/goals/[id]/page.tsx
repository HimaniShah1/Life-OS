import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import GoalEditor from "@/components/GoalEditor";
import PathTree from "@/components/PathTree";
import ProblemPlan, { type PlanSummary } from "@/components/ProblemPlan";
import { listFor, type StudyList } from "@/lib/db/lists";
import { finishEstimate } from "@/lib/domain/lists";
import ProgressBar from "@/components/ProgressBar";
import Photo from "@/components/Photo";
import GoalActions from "@/components/GoalActions";
import GoalPlan from "@/components/GoalPlan";
import { getPlan } from "@/lib/db/plans";
import { getModule } from "@/lib/modules";
import ProgressControl from "@/components/ProgressControl";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { label } from "@/lib/domain/dates";
import { formatMinutes } from "@/lib/domain/format";
import { buildTree, gapSentence, pace } from "@/lib/domain/progress";
import { ancestors, childHorizon, isDone, nextAction } from "@/lib/domain/tasks";
import type { GoalNode } from "@/lib/domain/types";
import { getAreaLookup, getAreas } from "@/lib/server/data";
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

/** What the goal page shows for a pasted problem list. */
function summarise(l: StudyList, today: string): PlanSummary {
  const topics = [...new Set(l.items.map((i) => i.topic))].map((topic) => {
    const mine = l.items.filter((i) => i.topic === topic);
    return { topic, total: mine.length, solved: mine.filter((i) => i.doneOn).length, numbers: mine.map((i) => i.number) };
  });
  const solved = l.items.filter((i) => i.doneOn).length;
  const finish = finishEstimate({ remaining: l.items.length - solved, solved, perWeek: l.perWeek, startedOn: l.startedOn, today });
  return {
    id: l.id, solved, total: l.items.length, perWeek: l.perWeek,
    finish: finish ? `${label(finish.date)} ${finish.date.slice(0, 4)}` : null, basis: finish?.basis ?? null,
    topics: topics.map(({ topic, solved, total }) => ({ topic, solved, total })),
    text: topics.map((t) => `${t.topic}: ${t.numbers.join(", ")}`).join("\n"),
  };
}

export default async function GoalDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const today = await getToday();
  const goals = await listGoals(getDb());
  const areas = await getAreaLookup();
  const node = find(buildTree(goals), id);
  if (!node) notFound();

  const p = pace(node, today);
  const next = nextAction(node);
  const measurable = node.children.length === 0 && (node.target > 1 || node.unit !== "");
  const real = node.children.filter((c) => c.recurrenceId == null);
  const steps = real.length > 0 ? real : node.children;
  const doneCount = steps.filter((c) => c.progress >= 1).length;
  const plan = await getPlan(getDb(), node.id);
  const year = node.endDate.slice(0, 4);
  const list = node.horizon === "day" ? null : await listFor(getDb(), node.id);

  const chain = ancestors(goals, node.id).map((g) => find(buildTree(goals), g.id)).filter((n): n is GoalNode => !!n);

  return (
    <main className="mx-auto max-w-2xl space-y-s4 p-s2 md:p-s4">
      <Link href="/goals" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} strokeWidth={1.5} /> Goals</Link>
      <Photo id={areas.imageId(node)} label={areas.name(node)} change={{ kind: "goal", id: node.id }} changeImageId={node.imageId} aspect="landscape" shape="landscape" className="aspect-[16/8] rounded-2xl" />
      <header className="space-y-1">
        <p className="eyebrow">{areas.name(node)}</p>
        <h1 className="text-3xl leading-tight md:text-4xl">{node.title}</h1>
        {node.description && <p className="max-w-prose whitespace-pre-line text-sm text-muted">{node.description}</p>}
        <p className="text-sm text-muted">{year} {node.horizon === "year" ? "goal" : node.horizon} · {label(node.startDate)} to {label(node.endDate)}</p>
      </header>

      <section className="space-y-3 border-y border-border py-s3">
        <p className="eyebrow">Where I stand</p>
        <p className="font-heading text-5xl">{Math.round(node.progress * 100)}%<span className="mt-1 block font-sans text-sm text-muted">done, with {Math.round(p.expected * 100)}% of the time gone</span></p>
        <ProgressBar value={node.progress} marker={p.expected} />
        <p className={`text-sm ${p.status === "behind" ? "text-behind" : p.status === "ahead" ? "text-ahead" : "text-info"}`}>{gapSentence(p.status, p.delta)}</p>
      </section>

      {/* A goal driven by a problem list is counted by ticking problems, not typed in by hand. */}
      {measurable && !(node.horizon === "week" && list) && (
        <section className="space-y-2"><p className="eyebrow">Update progress</p><ProgressControl id={node.id} current={node.current} target={node.target} unit={node.unit} /></section>
      )}
      {node.children.length === 0 && !measurable && (
        <section className="space-y-1"><p className="eyebrow">Status</p>
          <TaskList tasks={[{ id: node.id, title: isDone(node) ? "Done" : "Mark as done", estMinutes: node.estMinutes, target: node.target, done: isDone(node) }]} />
        </section>
      )}

      {node.horizon !== "day" && <ProblemPlan key={list?.id ?? "none"} goalId={node.id} summary={list && summarise(list, today)} weekly={node.horizon === "week" && node.target > 1 ? node.target : 20} />}

      {node.children.length > 0 && (
        <section className="space-y-s2">
          <p className="eyebrow">Next</p>
          {next ? (
            <>
              <div>
                <Link href={`/goals/${next.id}`} className="block font-heading text-2xl leading-snug">{next.title}</Link>
                {next.estMinutes > 0 && <p className="mt-1 text-sm text-muted">{formatMinutes(next.estMinutes)}</p>}
              </div>
              <StartNextTask next={{ id: next.id, title: next.title, actualMinutes: next.actualMinutes, target: next.target }} />
            </>
          ) : (
            <p className="text-sm text-muted">Everything under this goal is done.</p>
          )}
        </section>
      )}

      <section className="space-y-s2">
        <div className="space-y-2">
          <div>
            <p className="eyebrow">The path</p>
            <h2 className="text-xl">From the goal to today {steps.length > 0 && <span className="font-sans text-sm text-muted">{doneCount} of {steps.length} steps done</span>}</h2>
          </div>
          <AddToggle horizon={childHorizon(node.horizon)} parentId={node.id} lifeAreaId={node.lifeAreaId} label="Add a milestone" text="Add milestone" />
        </div>
        <PathTree chain={chain} current={node} />
        {node.children.length === 0 && <p className="text-sm text-muted">No milestones yet. Break this into one small step.</p>}
      </section>

      {plan && <GoalPlan goalId={node.id} moduleName={getModule(plan.moduleKey).name} strategy={plan.strategy} doneWhen={plan.doneWhen} metrics={plan.metrics} systems={plan.systems} />}

      <NoteSection owner={{ type: "goal", id: node.id }} />
      <GoalActions id={node.id} status={node.status} leaf={node.children.length === 0} />
      <GoalEditor goal={node} areas={(await getAreas()).filter((a) => a.active || a.id === node.lifeAreaId)} />
    </main>
  );
}
