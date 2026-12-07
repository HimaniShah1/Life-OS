import { addDays, daysBetween } from "./dates";
import type { Goal } from "./types";

/** This week's goals that have a number to divide: "20 problems", "4 posts". Goals with their own steps are left alone. */
export function sharedGoals(goals: Goal[], today: string): Goal[] {
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  return goals.filter(
    (g) =>
      g.horizon === "week" && g.target > 1 && !parents.has(g.id) && g.startDate <= today && g.endDate >= today &&
      (g.status === "planned" || g.status === "in_progress" || g.status === "completed"),
  );
}

export interface DayShare {
  /** How much to do today. */
  share: number;
  /** How much of it is done. */
  done: number;
  /** How far behind the even spread the day started. */
  leftover: number;
  /** The goal's count once today's share is done. */
  to: number;
}

/**
 * Today's share: what was left when the day began, over the days left, rounded up. So a missed day spreads over
 * the days that remain. `startCurrent` is the goal's count when the day began.
 */
export function dayShare(g: Goal, startCurrent: number, today: string): DayShare | null {
  const remaining = g.target - startCurrent;
  if (today < g.startDate || today > g.endDate || remaining <= 0) return null;
  const share = Math.ceil(remaining / (daysBetween(today, g.endDate) + 1));
  // What the even spread expected by now. Days before the goal was added were never missed.
  const added = g.createdAt.slice(0, 10);
  let unplanned = g.target;
  for (let d = added > g.startDate ? added : g.startDate; d < today; d = addDays(d, 1)) unplanned -= Math.ceil(unplanned / (daysBetween(d, g.endDate) + 1));
  return {
    share,
    done: Math.max(0, Math.min(share, g.current - startCurrent)),
    leftover: Math.max(0, Math.min(remaining, g.target - unplanned - startCurrent)),
    to: Math.min(g.target, startCurrent + share),
  };
}
