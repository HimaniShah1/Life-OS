import type { Goal } from "./types";

/** 0 none, 1 low, 2 medium, 3 high. */
export const PRIORITIES = [
  { value: 3, label: "High", pill: "border-behind/30 bg-behind/10 text-behind" },
  { value: 2, label: "Medium", pill: "border-[#b45309]/30 bg-[#b45309]/10 text-[#b45309]" },
  { value: 1, label: "Low", pill: "border-ahead/30 bg-ahead/10 text-ahead" },
] as const;

export const priorityOf = (n: number) => PRIORITIES.find((p) => p.value === n) ?? null;

/** The order of a task list: highest priority first, then the order the tasks were added. */
export const byPriority = (a: Goal, b: Goal) => b.priority - a.priority || a.sortOrder - b.sortOrder || a.id - b.id;
