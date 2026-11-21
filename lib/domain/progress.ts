import { daysBetween } from "./dates";
import type { Goal, GoalNode, PaceStatus } from "./types";

/** Builds the tree. A parent's progress is the average of its children; a leaf's is current over target. */
export function buildTree(goals: Goal[]): GoalNode[] {
  const map = new Map<number, GoalNode>();
  goals.forEach((g) => map.set(g.id, { ...g, children: [], progress: 0 }));
  const roots: GoalNode[] = [];
  map.forEach((n) => {
    const parent = n.parentId != null ? map.get(n.parentId) : undefined;
    (parent ? parent.children : roots).push(n);
  });
  const calc = (n: GoalNode): number => {
    n.progress = n.children.length
      ? n.children.reduce((sum, c) => sum + calc(c), 0) / n.children.length
      : n.target > 0
        ? Math.min(1, Math.max(0, n.current / n.target))
        : 0;
    return n.progress;
  };
  roots.forEach(calc);
  return roots;
}

/** Share of the period elapsed on `onDate`, from 0 to 1, counting both end days. */
export function elapsed(g: Pick<Goal, "startDate" | "endDate">, onDate: string): number {
  const total = daysBetween(g.startDate, g.endDate) + 1;
  const done = daysBetween(g.startDate, onDate) + 1;
  return total > 0 ? Math.max(0, Math.min(1, done / total)) : 1;
}

/** Pace is progress minus share of period elapsed. Within 10 points counts as on track. */
export function pace(node: GoalNode, onDate: string): { expected: number; delta: number; status: PaceStatus } {
  if (onDate < node.startDate) return { expected: 0, delta: 0, status: "not-started" };
  const expected = elapsed(node, onDate);
  const delta = node.progress - expected;
  if (onDate > node.endDate) return { expected: 1, delta, status: "ended" };
  const status: PaceStatus = delta > 0.1 ? "ahead" : delta < -0.1 ? "behind" : "on-track";
  return { expected, delta, status };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
