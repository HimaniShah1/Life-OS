import { addDays, weekStart } from "./dates";
import type { Goal } from "./types";

export interface DayProgress {
  done: number;
  total: number;
  /** 0 to 1, with part credit for a share that is part done. */
  fraction: number;
}

/** One day's tasks and routines. Dropped ones are no longer part of the day; not done and carried still are. */
function dayTasks(goals: Goal[], date: string): Goal[] {
  const parents = new Set(goals.map((g) => g.parentId).filter((id): id is number => id != null));
  return goals.filter((g) => g.horizon === "day" && g.startDate === date && !parents.has(g.id) && g.status !== "dropped");
}

/** Every tickable row under Today: tasks, routines, listed problems and the shares of counted weekly goals. */
export function todayProgress(
  goals: Goal[],
  today: string,
  extra: { problems?: { done: boolean }[]; shares?: { share: number; done: number }[] } = {},
): DayProgress {
  const parts = [
    ...dayTasks(goals, today).map((g) => (g.status === "completed" ? 1 : 0)),
    ...(extra.problems ?? []).map((p) => (p.done ? 1 : 0)),
    ...(extra.shares ?? []).map((s) => Math.min(1, s.done / s.share)),
  ];
  const total = parts.length;
  return {
    total,
    done: parts.filter((x) => x >= 1).length,
    fraction: total ? parts.reduce<number>((a, b) => a + b, 0) / total : 0,
  };
}

/** The week day by day: how many tasks and routines were finished on each. */
export function weekDays(goals: Goal[], today: string): { date: string; done: number; total: number }[] {
  const start = weekStart(today);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    const mine = dayTasks(goals, date);
    return { date, done: mine.filter((g) => g.status === "completed").length, total: mine.length };
  });
}
