import { buildTree, pace } from "./progress";
import { ancestors, tasksFor } from "./tasks";
import type { Goal, GoalNode, GoalStatus } from "./types";

/** No limit yet: the first week (and any week before there is a result to learn from) is how the limit is learned. */
export const NO_LIMIT = 0;
/** Keeping at least this share of promises earns a bigger week. */
export const GROW_AT = 0.8;
const GROWTH = 1.15;

/** Only finished work keeps a promise. Skipped, dropped, carried or still open is not kept. */
export const isKept = (s: GoalStatus) => s === "completed";

export function score(statuses: GoalStatus[]): { committed: number; kept: number } {
  return { committed: statuses.length, kept: statuses.filter(isKept).length };
}

/**
 * Next week's number of promised goals, earned from the last week that had any. No data yet: no limit.
 * Below 80% kept: what was kept plus one. At 80% or more: grow by about 15%, at least one.
 */
export function nextLimit(last: { committed: number; kept: number; limit: number } | null): number {
  if (!last) return NO_LIMIT;
  if (last.committed === 0) return last.limit;
  if (last.kept / last.committed >= GROW_AT) return Math.max(last.committed + 1, Math.round(last.committed * GROWTH));
  return Math.max(1, last.kept + 1);
}

/** Whether a week with this limit has room for one more promise. */
export const hasRoom = (limit: number, count: number) => limit === NO_LIMIT || count < limit;

export const refusalMessage = (limit: number) => `You've earned ${limit} this week. Finish them to unlock more.`;
export const autoPickMessage = (n: number) => `You didn't choose, so I picked your ${n}.`;

const isOpen = (g: Goal) => g.status === "planned" || g.status === "in_progress";

function nodesById(goals: Goal[]): Map<number, GoalNode> {
  const out = new Map<number, GoalNode>();
  const walk = (n: GoalNode) => { out.set(n.id, n); n.children.forEach(walk); };
  buildTree(goals).forEach(walk);
  return out;
}

/**
 * The coach's suggested promises for a week: open week goals, in pick order, at most `limit` (all with no limit).
 * Nearest top-level deadline first, then goals that are behind pace, then date, sort order and id.
 */
export function suggestCommitments(pool: Goal[], goals: Goal[], limit: number, today: string): number[] {
  const nodes = nodesById(goals);
  const ranked = pool
    .filter((t) => t.horizon === "week" && isOpen(t))
    .map((t) => {
      const chain = ancestors(goals, t.id);
      const behind = chain.some((a) => {
        const n = nodes.get(a.id);
        const s = n ? pace(n, today).status : null;
        return s === "behind" || s === "overdue";
      });
      return { t, deadline: chain[0]?.endDate ?? "9999-12-31", behind };
    });
  ranked.sort((a, b) =>
    a.deadline.localeCompare(b.deadline) ||
    Number(b.behind) - Number(a.behind) ||
    a.t.endDate.localeCompare(b.t.endDate) ||
    a.t.sortOrder - b.t.sortOrder ||
    a.t.id - b.t.id);
  return (limit === NO_LIMIT ? ranked : ranked.slice(0, Math.max(0, limit))).map((r) => r.t.id);
}

/** Today's tasks split into promises (shown under Today) and extras (folded under "Not this week"). */
export function splitToday(tasks: Goal[], promised: Set<number>): { promises: Goal[]; extras: Goal[] } {
  return { promises: tasks.filter((t) => promised.has(t.id)), extras: tasks.filter((t) => !promised.has(t.id)) };
}

/** "Kept 3 of 5 this week · 2 to go", from live statuses. A promise whose task is gone counts, but not as kept. */
export function weekLine(goals: Goal[], promisedIds: (number | null)[]): string {
  const byId = new Map(goals.map((g) => [g.id, g]));
  const items = promisedIds.map((id) => (id == null ? undefined : byId.get(id)));
  const kept = items.filter((g) => g && isKept(g.status)).length;
  const open = items.filter((g) => g && isOpen(g)).length;
  return `Kept ${kept} of ${items.length} this week · ${open} to go`;
}

/**
 * The evening check-in for a date: promises stay listed once marked not done, so the answer is visible;
 * extras show only while open or done, like before.
 */
export function checkInFor(goals: Goal[], date: string, promised: Set<number>): { promises: Goal[]; extras: Goal[] } {
  const listed = tasksFor(goals, date);
  const ids = new Set(listed.map((t) => t.id));
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  const notDone = goals.filter((g) => g.horizon === "day" && g.startDate === date && g.status === "skipped" && promised.has(g.id) && !parents.has(g.id) && !ids.has(g.id));
  const all = [...listed, ...notDone].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
  return splitToday(all, promised);
}
