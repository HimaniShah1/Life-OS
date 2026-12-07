import { addDays } from "./dates";
import { doneMinutes } from "./capacity";
import type { NewGoal } from "@/lib/db/goals";
import type { Goal } from "./types";

export interface CarryPlan {
  /** Minutes still owed, carried into next week. */
  remainingMinutes: number;
  /** How this week's goal is closed. It keeps what was done and is marked carried forward. */
  closeThis: Partial<Goal>;
  /** Next week's goal, for the remainder only. */
  createNext: NewGoal;
}

/**
 * What "Carry remaining time" does to an unfinished goal at the weekly review.
 * Planned 90 and done 30 carries 60. The old goal keeps its 30 as history and is marked carried forward.
 * A day task leaves its week container, because that container ends this week.
 */
export function planCarry(goal: Goal, nextWeekStart: string): CarryPlan {
  const isDay = goal.horizon === "day";
  const done = Math.round(doneMinutes(goal));
  const remaining = Math.max(0, goal.estMinutes - done);
  const measurable = goal.current > 0 && goal.target > 0;
  const leftTarget = measurable ? Math.max(0, goal.target - goal.current) : goal.target;

  const closeThis: Partial<Goal> =
    done > 0
      ? { status: "carried_forward", estMinutes: done, target: measurable ? goal.current : 1, current: measurable ? goal.current : 1 }
      : { status: "carried_forward" };

  return {
    remainingMinutes: remaining,
    closeThis,
    createNext: {
      title: goal.title,
      description: goal.description,
      horizon: goal.horizon,
      parentId: isDay ? null : goal.parentId,
      startDate: nextWeekStart,
      endDate: isDay ? nextWeekStart : addDays(nextWeekStart, 6),
      target: leftTarget > 0 ? leftTarget : 1,
      current: 0,
      unit: goal.unit,
      estMinutes: remaining,
      priority: goal.priority,
      lifeAreaId: goal.lifeAreaId,
      imageId: goal.imageId,
      carriedFromId: goal.id,
      clientOpId: `carry:${goal.id}:${nextWeekStart}`,
    },
  };
}
