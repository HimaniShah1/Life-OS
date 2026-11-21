import { monthRange, weekEnd, weekStart, yearRange } from "./dates";
import type { Horizon } from "./types";

/** The dates a goal gets when you type only a title. `today` is the client's local date. */
export function defaultDates(horizon: Horizon, today: string): { startDate: string; endDate: string } {
  switch (horizon) {
    case "day": return { startDate: today, endDate: today };
    case "week": return { startDate: weekStart(today), endDate: weekEnd(today) };
    case "month": { const r = monthRange(today); return { startDate: r.start, endDate: r.end }; }
    case "year": { const r = yearRange(today); return { startDate: r.start, endDate: r.end }; }
  }
}
