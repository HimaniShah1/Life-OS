import type { GoalStatus } from "./types";

/** The first week ever: one promise a day. */
export const FIRST_LIMIT = 7;
/** Keeping at least this share of promises earns a bigger week. */
export const GROW_AT = 0.8;
const GROWTH = 1.15;

/** Only finished work keeps a promise. Skipped, dropped, carried or still open is not kept. */
export const isKept = (s: GoalStatus) => s === "completed";

export function score(statuses: GoalStatus[]): { committed: number; kept: number } {
  return { committed: statuses.length, kept: statuses.filter(isKept).length };
}

/**
 * Next week's number of promises, earned from the last week that had any.
 * Below 80% kept: what was kept plus one. At 80% or more: grow by about 15%, at least one.
 */
export function nextLimit(last: { committed: number; kept: number; limit: number } | null): number {
  if (!last) return FIRST_LIMIT;
  if (last.committed === 0) return last.limit;
  if (last.kept / last.committed >= GROW_AT) return Math.max(last.committed + 1, Math.round(last.committed * GROWTH));
  return Math.max(1, last.kept + 1);
}

export const refusalMessage = (limit: number) => `You've earned ${limit} this week. Finish them to unlock more.`;
export const autoPickMessage = (n: number) => `You didn't choose, so I picked your ${n}.`;
