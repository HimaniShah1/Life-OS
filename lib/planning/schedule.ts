import type { Frequency } from "@/lib/domain/recurrence";

const SPREAD: Record<number, number[]> = { 1: [3], 2: [2, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5], 6: [1, 2, 3, 4, 5, 6] };

/** Spreads N sessions a week over ISO weekdays (Monday = 1) so they are not bunched together. */
export function spreadWeekdays(perWeek: number): { frequency: Frequency; weekdays: number[] } {
  const n = Math.min(7, Math.max(1, Math.round(perWeek)));
  return n >= 7 ? { frequency: "daily", weekdays: [] } : { frequency: "weekdays", weekdays: SPREAD[n] };
}
