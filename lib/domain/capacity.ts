import { weekEnd } from "./dates";
import { formatHours } from "./format";
import type { Goal } from "./types";

const isDone = (g: Goal) => g.target > 0 && g.current >= g.target;

/** Goals that carry their own hours: those with no child in the list, so a parent never counts twice. */
export function leaves(goals: Goal[]): Goal[] {
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  return goals.filter((g) => !parents.has(g.id));
}

export function weekCapacity(goals: Goal[], weekStartDate: string, capacityHours: number) {
  const end = weekEnd(weekStartDate);
  const inWeek = leaves(goals).filter((g) => g.endDate >= weekStartDate && g.endDate <= end);
  const planned = inWeek.reduce((s, g) => s + g.estHours, 0);
  const completed = inWeek.filter(isDone).reduce((s, g) => s + g.estHours, 0);
  return {
    planned,
    completed,
    available: Math.max(0, capacityHours - planned),
    over: Math.max(0, planned - capacityHours),
  };
}

export function dayUsage(goals: Goal[], date: string, dailyCapacityHours: number) {
  const planned = leaves(goals)
    .filter((g) => g.horizon === "day" && g.startDate === date)
    .reduce((s, g) => s + g.estHours, 0);
  return { planned, usedFraction: dailyCapacityHours > 0 ? planned / dailyCapacityHours : 0 };
}

/** Leaf goals that fall in the week, which are the ones whose hours count. */
export function weekLeaves(goals: Goal[], weekStartDate: string): Goal[] {
  const end = weekEnd(weekStartDate);
  return leaves(goals).filter((g) => g.endDate >= weekStartDate && g.endDate <= end);
}

/** The over-planned banner text, or null when the week fits. */
export function overPlannedWarning(c: { planned: number; completed: number; over: number }): string | null {
  if (c.over <= 0) return null;
  const rate = c.planned > 0 ? Math.round((c.completed / c.planned) * 100) : 0;
  return `You overplanned by ${formatHours(c.over)}. Your execution rate was ${rate}%.`;
}
