import { byPriority } from "./priority";
import { addDays, weekEnd, weekStart } from "./dates";
import { buildTree, elapsed, pace } from "./progress";
import type { Goal, GoalNode, Horizon, PaceStatus } from "./types";

export const isDone = (g: Pick<Goal, "status">) => g.status === "completed";
const isOpen = (g: Pick<Goal, "status">) => g.status === "planned" || g.status === "in_progress";

/** Today's tasks: day goals that start on `date` and have no children, in the order they were added. */
export function tasksFor(goals: Goal[], date: string): Goal[] {
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  return goals
    .filter((g) => g.horizon === "day" && g.startDate === date && !parents.has(g.id) && (isOpen(g) || isDone(g)))
    .sort(byPriority);
}

export function nextTask(goals: Goal[], date: string): Goal | null {
  const open = tasksFor(goals, date).filter((g) => !isDone(g));
  return open.find((g) => g.status === "in_progress") ?? open[0] ?? null;
}

const flatten = (nodes: GoalNode[]): GoalNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);

export interface WeekSummary {
  count: number;
  progress: number;
  elapsed: number;
  delta: number;
  status: PaceStatus;
}

/** How this week's week-goals are doing against the share of the week gone. */
export function weekSummary(goals: Goal[], today: string): WeekSummary {
  const ws = weekStart(today);
  const we = weekEnd(today);
  const mine = flatten(buildTree(goals)).filter((n) => n.horizon === "week" && n.startDate === ws && (isOpen(n) || isDone(n)));
  const progress = mine.length ? mine.reduce((s, n) => s + n.progress, 0) / mine.length : 0;
  const p = pace({ startDate: ws, endDate: we, progress } as GoalNode, today);
  // While the week is still running, "ahead" is more useful than "completed": it says how far ahead.
  const live = today >= ws && today <= we;
  const status: PaceStatus = !mine.length ? "not-started" : live && p.status === "completed" ? (p.delta > 0.1 ? "ahead" : "on-track") : p.status;
  return { count: mine.length, progress, elapsed: p.expected, delta: p.delta, status };
}

const RANK: Record<Horizon, number> = { year: 0, month: 1, week: 2, day: 3 };

/** Top-level goals running today, widest horizon first. */
export function glanceGoals(goals: Goal[], today: string, limit = 4): GoalNode[] {
  return buildTree(goals)
    .filter((n) => n.startDate <= today && n.endDate >= today && (isOpen(n) || isDone(n)))
    .sort((a, b) => RANK[a.horizon] - RANK[b.horizon] || a.id - b.id)
    .slice(0, limit);
}

/** The first unfinished leaf under a goal, depth first. A goal with no children has no next action. */
export function nextAction(node: GoalNode): GoalNode | null {
  for (const c of node.children) {
    if (c.children.length) {
      const inner = nextAction(c);
      if (inner) return inner;
    } else if (isOpen(c)) return c;
  }
  return null;
}

/** The horizon one step below, used for milestones added under a goal. */
export const childHorizon = (h: Horizon): Horizon => (h === "year" ? "month" : h === "month" ? "week" : "day");

export { addDays, elapsed };

/** The chain of parents above a goal, widest first (year, month, week). */
export function ancestors(goals: Goal[], id: number): Goal[] {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const chain: Goal[] = [];
  let cur = byId.get(id)?.parentId ?? null;
  while (cur != null && chain.length < 6) {
    const g = byId.get(cur);
    if (!g) break;
    chain.unshift(g);
    cur = g.parentId;
  }
  return chain;
}
