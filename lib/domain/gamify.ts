import { addDays } from "./dates";
import type { Goal } from "./types";

/** Every XP number lives here. Screens and routes read these rules, never their own numbers. */
export const XP_RULES = {
  /** Only finished goals of these types pay, so a parent never pays twice for its children's work. */
  eligibleHorizons: ["day", "week"] as readonly string[],
  /** Points for any finished task. */
  base: 10,
  /** Extra points per estimated hour. */
  perHour: 10,
  /** XP for level 1 to 2, then this many more for each level after. */
  firstLevel: 100,
  levelStep: 50,
} as const;

export const xpEligible = (g: Pick<Goal, "horizon">) => XP_RULES.eligibleHorizons.includes(g.horizon);

export function xpForGoal(g: Pick<Goal, "horizon" | "estMinutes">): number {
  if (!xpEligible(g)) return 0;
  return XP_RULES.base + Math.round((XP_RULES.perHour * Math.max(0, g.estMinutes)) / 60);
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
  let need: number = XP_RULES.firstLevel;
  while (left >= need) {
    left -= need;
    level += 1;
    need += XP_RULES.levelStep;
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
