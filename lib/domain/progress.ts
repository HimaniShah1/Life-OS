import { daysBetween } from "./dates";
import { isClosedStatus, type Goal, type GoalNode, type PaceStatus } from "./types";

type Shape = Pick<Goal, "status" | "target" | "current">;

/** How much of one goal's own work is done, 0 to 1. Used for leaves. */
export function leafFraction(g: Shape): number {
  if (g.status === "completed") return 1;
  return g.target > 0 ? Math.min(1, Math.max(0, g.current / g.target)) : 0;
}

/**
 * Progress is never stored for a parent. A leaf is current over target (a completed task is 1).
 * A parent is the average of its children. A dropped, skipped or carried goal with nothing done
 * is left out of the average, because it is no longer part of the plan.
 */
export function calculateProgress(g: Shape, children: { progress: number; status: Goal["status"]; recurrenceId?: number | null }[]): number {
  if (children.length === 0) return leafFraction(g);
  // Habit instances are not milestones. When a goal has real milestones they are measured by those,
  // and the habit work shows up as time and consistency. A goal with only habits is measured by them.
  const real = children.filter((c) => c.recurrenceId == null);
  const pool = real.length > 0 ? real : children;
  const counted = pool.filter((c) => !isClosedStatus(c.status) || c.progress > 0);
  if (counted.length === 0) return 0;
  return counted.reduce((sum, c) => sum + c.progress, 0) / counted.length;
}

/** Builds the tree and fills in every node's progress from its children. */
export function buildTree(goals: Goal[]): GoalNode[] {
  const map = new Map<number, GoalNode>();
  goals.forEach((g) => map.set(g.id, { ...g, children: [], progress: 0 }));
  const roots: GoalNode[] = [];
  map.forEach((n) => {
    const parent = n.parentId != null ? map.get(n.parentId) : undefined;
    (parent ? parent.children : roots).push(n);
  });
  const calc = (n: GoalNode): number => {
    n.children.sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
    n.children.forEach(calc);
    n.progress = calculateProgress(n, n.children);
    return n.progress;
  };
  roots.forEach(calc);
  return roots;
}

/** Share of the period elapsed on `onDate`, from 0 to 1, counting both end days. */
export function calculateExpectedProgress(g: Pick<Goal, "startDate" | "endDate">, onDate: string): number {
  // Only finished days count: on the first morning nothing is expected yet, so you are never behind before you start.
  const total = daysBetween(g.startDate, g.endDate) + 1;
  const done = daysBetween(g.startDate, onDate);
  return total > 0 ? Math.max(0, Math.min(1, done / total)) : 1;
}
export const elapsed = calculateExpectedProgress;

/** Pace is progress minus expected progress, as a fraction. Negative means behind. */
export const calculatePace = (progress: number, expected: number) => progress - expected;

/** Within 10 points of expected counts as on track. */
export function calculateStatus(
  g: Pick<Goal, "startDate" | "endDate" | "status">,
  progress: number,
  expected: number,
  onDate: string,
): PaceStatus {
  if (g.status === "completed" || progress >= 1) return "completed";
  if (onDate < g.startDate) return "not-started";
  if (onDate > g.endDate) return "overdue";
  const delta = calculatePace(progress, expected);
  return delta > 0.1 ? "ahead" : delta < -0.1 ? "behind" : "on-track";
}

/** Everything the screens need about a goal's timing, from one place. */
export function pace(node: GoalNode, onDate: string): { expected: number; delta: number; status: PaceStatus } {
  const expected = onDate < node.startDate ? 0 : onDate > node.endDate ? 1 : calculateExpectedProgress(node, onDate);
  const delta = calculatePace(node.progress, expected);
  return { expected, delta: onDate < node.startDate ? 0 : delta, status: calculateStatus(node, node.progress, expected, onDate) };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Text for the status label. `delta` is progress minus expected, as a fraction. */
export function paceLabel(status: PaceStatus, delta: number): string {
  const points = Math.round(Math.abs(delta) * 100);
  switch (status) {
    case "ahead": return `Ahead by ${points}%`;
    case "behind": return `Behind by ${points}%`;
    case "on-track": return "On track";
    case "not-started": return "Not started";
    case "completed": return "Completed";
    case "overdue": return "Overdue";
  }
}

/** The gap in plain words, no guilt. */
export function gapSentence(status: PaceStatus, delta: number): string {
  const n = Math.round(Math.abs(delta) * 100);
  const pts = `${n} percentage point${n === 1 ? "" : "s"}`;
  switch (status) {
    case "behind": return `You are ${pts} behind where you should be.`;
    case "ahead": return `You are ${pts} ahead of where you should be.`;
    case "on-track": return n === 0 ? "You are right where you should be." : `You are within ${pts} of where you should be.`;
    case "not-started": return "This has not started yet.";
    case "completed": return "This is done.";
    case "overdue": return `This period is over and the goal is ${n}% short of done.`;
  }
}
