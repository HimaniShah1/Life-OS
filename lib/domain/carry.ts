import { addDays } from "./dates";
import type { NewGoal } from "@/lib/db/goals";
import type { Goal } from "./types";

const quarter = (h: number) => Math.round(h * 4) / 4;

export type CarryResult =
  | { closeThis: Partial<Goal>; createNext: NewGoal }
  | { move: Partial<Goal> };

/**
 * What "Carry" does to an unfinished goal at the weekly review.
 * Nothing done: move the whole goal to next week. Partly done: close this week at what was done
 * and create next week's goal for the remainder only, with estimated hours in proportion.
 * A day task leaves its week container, because that container ends this week.
 */
export function carryRemainder(goal: Goal, nextWeekStart: string): CarryResult {
  const isDay = goal.horizon === "day";
  const startDate = nextWeekStart;
  const endDate = isDay ? nextWeekStart : addDays(nextWeekStart, 6);
  const parentId = isDay ? null : goal.parentId;

  if (goal.current <= 0) return { move: { startDate, endDate, parentId } };

  const remaining = Math.max(0, goal.target - goal.current);
  const fraction = goal.target > 0 ? remaining / goal.target : 0;
  return {
    closeThis: { target: goal.current, estHours: Math.max(0, goal.estHours - quarter(goal.estHours * fraction)) },
    createNext: {
      title: goal.title,
      horizon: goal.horizon,
      parentId,
      startDate,
      endDate,
      target: remaining,
      current: 0,
      unit: goal.unit,
      estHours: quarter(goal.estHours * fraction),
      area: goal.area,
      clientOpId: `carry:${goal.id}:${nextWeekStart}`,
    },
  };
}
