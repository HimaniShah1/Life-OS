import type { Goal } from "./types";

/** 0 none, 1 low, 2 medium, 3 high. */
export const PRIORITIES = [
  { value: 3, label: "High", text: "text-behind" },
  { value: 2, label: "Medium", text: "text-info" },
  { value: 1, label: "Low", text: "text-muted" },
] as const;

export const priorityOf = (n: number) => PRIORITIES.find((p) => p.value === n) ?? null;

/** The order of a task list: highest priority first, then the order the tasks were added. */
export const byPriority = (a: Goal, b: Goal) => b.priority - a.priority || a.sortOrder - b.sortOrder || a.id - b.id;
