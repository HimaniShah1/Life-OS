import { describe, expect, it } from "vitest";
import { calculateCapacity, dayUsage, doneMinutes, weekCapacity } from "@/lib/domain/capacity";
import { goal } from "./helpers";

const WEEK = "2026-11-16";

describe("weekCapacity", () => {
  const goals = [
    goal({ startDate: "2026-11-17", endDate: "2026-11-17", horizon: "day", estMinutes: 180, current: 1 }),
    goal({ startDate: "2026-11-18", endDate: "2026-11-18", horizon: "day", estMinutes: 240 }),
    goal({ startDate: "2026-11-25", endDate: "2026-11-25", horizon: "day", estMinutes: 540 }), // next week
  ];

  it("counts planned, completed and remaining minutes inside the week only", () => {
    const c = weekCapacity(goals, WEEK, 20 * 60);
    expect(c.planned).toBe(420);
    expect(c.completed).toBe(180);
    expect(c.remaining).toBe(240);
    expect(c.available).toBe(780);
  });

  it("12h capacity with 14h planned is 2h over", () => {
    const big = [goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 14 * 60 })];
    const c = calculateCapacity(big, WEEK, 12 * 60);
    expect(c.over).toBe(120);
    expect(c.available).toBe(0);
  });

  it("over is 0 when under capacity", () => {
    expect(weekCapacity(goals, WEEK, 40 * 60).over).toBe(0);
  });

  it("does not double count a parent and its children", () => {
    const parent = goal({ id: 900, horizon: "week", estMinutes: 600, startDate: "2026-11-16", endDate: "2026-11-22" });
    const kid = goal({ parentId: 900, horizon: "day", estMinutes: 120, startDate: "2026-11-17", endDate: "2026-11-17" });
    expect(weekCapacity([parent, kid], WEEK, 40 * 60).planned).toBe(120);
  });

  it("a dropped task stops asking for time but keeps what was already done", () => {
    const dropped = goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 90, actualMinutes: 30, status: "dropped" });
    const untouched = goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 60, status: "dropped" });
    const c = weekCapacity([dropped, untouched], WEEK, 600);
    expect(c.planned).toBe(30);
    expect(c.completed).toBe(30);
    expect(c.remaining).toBe(0);
  });
});

describe("doneMinutes", () => {
  it("is the larger of measured progress and tracked time, capped at the estimate", () => {
    expect(doneMinutes(goal({ estMinutes: 100, target: 10, current: 4 }))).toBe(40);
    expect(doneMinutes(goal({ estMinutes: 100, actualMinutes: 70 }))).toBe(70);
    expect(doneMinutes(goal({ estMinutes: 100, actualMinutes: 500 }))).toBe(100);
    expect(doneMinutes(goal({ estMinutes: 100, status: "completed", current: 1 }))).toBe(100);
  });
});

describe("dayUsage", () => {
  it("divides planned minutes by daily capacity", () => {
    const gs = [
      goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 90 }),
      goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 90 }),
    ];
    expect(dayUsage(gs, "2026-11-17", 360)).toEqual({ planned: 180, usedFraction: 0.5 });
  });
  it("zero capacity gives 0, not Infinity", () => {
    expect(dayUsage([], "2026-11-17", 0).usedFraction).toBe(0);
  });
});
