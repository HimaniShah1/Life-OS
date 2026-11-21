import { weekEnd } from "./dates";
import { formatDuration } from "./format";
import { leafFraction } from "./progress";
import { isClosedStatus, type Goal } from "./types";

/** Goals that carry their own minutes: those with no child in the list, so a parent never counts twice. */
export function leaves(goals: Goal[]): Goal[] {
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  return goals.filter((g) => !parents.has(g.id));
}

/**
 * Minutes of a goal that were really worked. A finished goal is all of its estimate. Otherwise the larger of the
 * measured share (current over target) and the time tracked with the timer, never more than the estimate.
 */
export function doneMinutes(g: Goal): number {
  if (g.status === "completed") return g.estMinutes;
  const measured = g.estMinutes * leafFraction(g);
  return Math.min(g.estMinutes, Math.max(measured, g.actualMinutes));
}

/** Minutes the goal still asks for in its own period. A closed goal asks for nothing beyond what it did. */
export function plannedMinutes(g: Goal): number {
  return isClosedStatus(g.status) ? doneMinutes(g) : g.estMinutes;
}

export const remainingMinutes = (g: Goal) => Math.max(0, plannedMinutes(g) - doneMinutes(g));

/** Leaf goals that fall in the week, which are the ones whose minutes count. */
export function weekLeaves(goals: Goal[], weekStartDate: string): Goal[] {
  const end = weekEnd(weekStartDate);
  return leaves(goals).filter((g) => g.endDate >= weekStartDate && g.endDate <= end);
}

export interface Capacity {
  planned: number;
  completed: number;
  remaining: number;
  available: number;
  over: number;
}

/** Planned, completed and remaining minutes for a week against a capacity in minutes. */
export function calculateCapacity(goals: Goal[], weekStartDate: string, capacityMinutes: number): Capacity {
  const inWeek = weekLeaves(goals, weekStartDate);
  const planned = inWeek.reduce((s, g) => s + plannedMinutes(g), 0);
  const completed = inWeek.reduce((s, g) => s + doneMinutes(g), 0);
  return {
    planned,
    completed,
    remaining: Math.max(0, planned - completed),
    available: Math.max(0, capacityMinutes - planned),
    over: Math.max(0, planned - capacityMinutes),
  };
}
export const weekCapacity = calculateCapacity;

export function dayUsage(goals: Goal[], date: string, dailyCapacityMinutes: number) {
  const planned = leaves(goals)
    .filter((g) => g.horizon === "day" && g.startDate === date)
    .reduce((s, g) => s + plannedMinutes(g), 0);
  return { planned, usedFraction: dailyCapacityMinutes > 0 ? planned / dailyCapacityMinutes : 0 };
}

/** The over-planned banner text, or null when the week fits. */
export function overPlannedWarning(c: Pick<Capacity, "planned" | "completed" | "over">): string | null {
  if (c.over <= 0) return null;
  const rate = c.planned > 0 ? Math.round((c.completed / c.planned) * 100) : 0;
  return `You overplanned by ${formatDuration(c.over)}. Your execution rate was ${rate}%.`;
}
