import { describe, expect, it } from "vitest";
import { generateRecurringTasks, occursOn } from "@/lib/domain/recurrence";

const rule = (r: Partial<Parameters<typeof occursOn>[0]>) => ({ frequency: "daily" as const, weekdays: [], dayOfMonth: null, startDate: "2026-11-16", endDate: null, ...r });

describe("generateRecurringTasks", () => {
  it("daily makes one task per day in range", () => {
    expect(generateRecurringTasks(rule({}), "2026-11-16", "2026-11-22")).toHaveLength(7);
  });
  it("selected weekdays: Mon to Fri makes 5 in a week (Gym 5x per week)", () => {
    expect(generateRecurringTasks(rule({ frequency: "weekdays", weekdays: [1, 2, 3, 4, 5] }), "2026-11-16", "2026-11-22")).toEqual([
      "2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20",
    ]);
  });
  it("3 chosen weekdays make 3 a week (Tennis 3x per week)", () => {
    expect(generateRecurringTasks(rule({ frequency: "weekdays", weekdays: [2, 4, 6] }), "2026-11-16", "2026-11-22")).toHaveLength(3);
  });
  it("weekly is one weekday", () => {
    expect(generateRecurringTasks(rule({ frequency: "weekly", weekdays: [3] }), "2026-11-16", "2026-12-06")).toEqual(["2026-11-18", "2026-11-25", "2026-12-02"]);
  });
  it("monthly lands on the day, and the 31st on the last day of a short month", () => {
    expect(generateRecurringTasks(rule({ frequency: "monthly", dayOfMonth: 31, startDate: "2026-01-01" }), "2026-01-01", "2026-03-31")).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
  });
  it("never produces a date before the start or after the end", () => {
    const r = rule({ startDate: "2026-11-18", endDate: "2026-11-20" });
    expect(generateRecurringTasks(r, "2026-11-10", "2026-11-30")).toEqual(["2026-11-18", "2026-11-19", "2026-11-20"]);
  });
});
