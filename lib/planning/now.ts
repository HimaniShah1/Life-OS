import { daysBetween } from "@/lib/domain/dates";
import { remainingMinutes } from "@/lib/domain/capacity";
import { formatDuration } from "@/lib/domain/format";
import { buildTree, pace } from "@/lib/domain/progress";
import { ancestors } from "@/lib/domain/tasks";
import type { Goal, GoalNode } from "@/lib/domain/types";

export interface NowPick {
  task: Goal;
  /** Minutes to spend now. */
  minutes: number;
  headline: string;
  reasons: string[];
}

const open = (g: Goal) => g.status === "planned" || g.status === "in_progress";
const flatten = (n: GoalNode[]): GoalNode[] => n.flatMap((x) => [x, ...flatten(x.children)]);

/**
 * One clear next action. Candidates are open leaf tasks due today or overdue. Each is scored on how late it
 * is, how far its goal is behind, how near its goal's deadline is, and whether it is already started.
 * The time offered fits the capacity left today (`freeMinutes`). Returns null when nothing is due.
 */
export function recommendNow(goals: Goal[], today: string, opts: { freeMinutes: number }): NowPick | null {
  const nodes = new Map(flatten(buildTree(goals)).map((n) => [n.id, n]));
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  const candidates = goals.filter((g) => g.horizon === "day" && !parents.has(g.id) && open(g) && g.startDate <= today);
  if (candidates.length === 0) return null;

  const scored = candidates.map((t) => {
    const reasons: string[] = [];
    let score = 0;
    const late = Math.max(0, daysBetween(t.startDate, today));
    if (t.priority === 3) { score += 9; reasons.push("you marked it high priority"); }
    else if (t.priority > 0) score += t.priority * 2;
    if (late > 0) { score += 6 + late * 2; reasons.push(late === 1 ? "it slipped from yesterday" : `it is ${late} days late`); }
    if (t.status === "in_progress" || t.actualMinutes > 0) { score += 4; reasons.push("you already started it"); }
    const chain = ancestors(goals, t.id).map((a) => nodes.get(a.id)).filter((n): n is GoalNode => !!n);
    for (const a of chain) {
      const p = pace(a, today);
      if (p.status === "behind" || p.status === "overdue") {
        score += 10 * Math.min(1, Math.abs(p.delta) / 0.4);
        reasons.push(`"${a.title}" is ${p.status === "overdue" ? "overdue" : `behind by ${Math.round(Math.abs(p.delta) * 100)}%`}`);
        break;
      }
    }
    const top = chain[0];
    if (top) {
      const left = daysBetween(today, top.endDate);
      if (left >= 0 && left <= 30) { score += ((30 - left) / 30) * 5; if (left <= 7) reasons.push(`the deadline is in ${left === 0 ? "less than a day" : `${left} days`}`); }
    }
    if (t.recurrenceId != null) score -= 1; // habits matter, but a dated task that slips costs more
    return { t, score, reasons };
  });
  scored.sort((a, b) => b.score - a.score || a.t.sortOrder - b.t.sortOrder || a.t.id - b.t.id);
  const best = scored[0];

  const need = remainingMinutes(best.t) || 45;
  const minutes = Math.max(15, Math.min(need, Math.max(15, opts.freeMinutes)));
  const why = best.reasons.slice(0, 2);
  return {
    task: best.t,
    minutes,
    headline: `Spend the next ${formatDuration(minutes)} on ${best.t.title}.`,
    reasons: why.length ? why : ["it is the next thing on your list"],
  };
}
