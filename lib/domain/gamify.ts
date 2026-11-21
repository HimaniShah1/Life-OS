import { addDays } from "./dates";
import type { Goal } from "./types";

/** Only finished day and week goals pay, so a parent never pays twice for its children's work. */
export const xpEligible = (g: Pick<Goal, "horizon">) => g.horizon === "day" || g.horizon === "week";

/** Builder's proposal, for Himani to approve: 10 points plus 10 per estimated hour. */
export function xpForGoal(g: Pick<Goal, "horizon" | "estHours">): number {
  if (!xpEligible(g)) return 0;
  return 10 + Math.round(10 * Math.max(0, g.estHours));
}

/** Consecutive days with a completion, counted back from today. Still alive if today is empty but yesterday is not. */
export function streak(completedDates: string[], today: string): number {
  const days = new Set(completedDates);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n += 1;
    cursor = addDays(cursor, -1);
  }
  return n;
}

/** Each level needs 50 more XP than the one before: level 1 to 2 takes 100, 2 to 3 takes 150, and so on. */
export function levelFor(totalXp: number): { level: number; intoLevel: number; toNext: number } {
  let level = 1;
  let left = Math.max(0, Math.floor(totalXp));
  let need = 100;
  while (left >= need) {
    left -= need;
    level += 1;
    need += 50;
  }
  return { level, intoLevel: left, toNext: need - left };
}

export interface BadgeStats {
  streak: number;
  level: number;
  xp: number;
}

/** Null when the gamification setting is off, so nothing can render a badge by accident. */
export function visibleBadges(enabled: boolean, stats: BadgeStats): BadgeStats | null {
  return enabled ? stats : null;
}
