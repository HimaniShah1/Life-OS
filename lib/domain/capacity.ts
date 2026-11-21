import { weekEnd } from "./dates";
import type { Goal } from "./types";

const isDone = (g: Goal) => g.target > 0 && g.current >= g.target;

/** Goals that carry their own hours: those with no child in the list, so a parent never counts twice. */
function leaves(goals: Goal[]): Goal[] {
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
