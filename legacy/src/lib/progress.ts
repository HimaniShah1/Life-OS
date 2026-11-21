import type { Goal } from "./api";
import { daysBetween, today } from "./dates";

export type Node = Goal & { children: Node[]; progress: number };

/** Build tree; progress rolls up (equal-weight average of children), leaves use current/target. */
export function buildTree(goals: Goal[]): Node[] {
  const map = new Map<number, Node>();
  goals.forEach((g) => map.set(g.id, { ...g, children: [], progress: 0 }));
  const roots: Node[] = [];
  map.forEach((n) => {
    const p = n.parent_id ? map.get(n.parent_id) : undefined;
    (p ? p.children : roots).push(n);
  });
  const calc = (n: Node): number => {
    n.progress = n.children.length
      ? n.children.reduce((s, c) => s + calc(c), 0) / n.children.length
      : Math.min(1, n.target > 0 ? n.current / n.target : 0);
    return n.progress;
  };
  roots.forEach(calc);
  return roots;
}

export function elapsed(g: { start_date: string; end_date: string }, now = today()) {
  const total = daysBetween(g.start_date, g.end_date) + 1;
  const done = daysBetween(g.start_date, now) + 1;
  return Math.max(0, Math.min(1, done / total));
}

export type Pace = { status: "ahead" | "on-track" | "behind" | "not-started" | "ended"; delta: number; expected: number };
/** Pace = actual progress minus the share of the period already elapsed. Within ±10 points counts as on track. */
export function pace(n: Node, now = today()): Pace {
  const expected = elapsed(n, now);
  if (now < n.start_date) return { status: "not-started", delta: 0, expected: 0 };
  const delta = n.progress - expected;
  if (now > n.end_date) return { status: "ended", delta, expected: 1 };
  return { status: delta > 0.1 ? "ahead" : delta < -0.1 ? "behind" : "on-track", delta, expected };
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
