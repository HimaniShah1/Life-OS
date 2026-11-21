import { addDays, daysBetween, isoWeekday } from "./dates";

export const FREQUENCIES = ["daily", "weekdays", "weekly", "monthly"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

export interface Rule {
  frequency: Frequency;
  /** ISO weekdays, Monday = 1 ... Sunday = 7. */
  weekdays: number[];
  dayOfMonth: number | null;
  startDate: string;
  endDate: string | null;
}

/** Does the rule produce a task on this date? */
export function occursOn(rule: Rule, date: string): boolean {
  if (date < rule.startDate || (rule.endDate && date > rule.endDate)) return false;
  switch (rule.frequency) {
    case "daily": return true;
    case "weekdays": return rule.weekdays.includes(isoWeekday(date));
    case "weekly": return isoWeekday(date) === (rule.weekdays[0] ?? isoWeekday(rule.startDate));
    case "monthly": {
      const want = rule.dayOfMonth ?? Number(rule.startDate.slice(8, 10));
      const [y, m, d] = date.split("-").map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      return d === Math.min(want, last); // the 31st lands on the last day of a short month
    }
  }
}

/** The dates in [from, to] on which a rule makes a task. Real instances are created for each, never one endless task. */
export function generateRecurringTasks(rule: Rule, from: string, to: string): string[] {
  const out: string[] = [];
  const days = Math.min(daysBetween(from, to), 400);
  for (let i = 0; i <= days; i++) {
    const d = addDays(from, i);
    if (occursOn(rule, d)) out.push(d);
  }
  return out;
}

export const parseWeekdays = (s: string): number[] =>
  s.split(",").map((x) => Number(x.trim())).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7);
