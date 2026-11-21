import { describe, expect, it } from "vitest";
import { dayUsage, weekCapacity } from "@/lib/domain/capacity";
import { defaultSlotFor, AREAS, SLOTS } from "@/lib/domain/areas";
import { goal } from "./helpers";

const WEEK = "2026-11-16";

describe("weekCapacity", () => {
  const goals = [
    goal({ startDate: "2026-11-17", endDate: "2026-11-17", horizon: "day", estHours: 3, target: 1, current: 1 }),
    goal({ startDate: "2026-11-18", endDate: "2026-11-18", horizon: "day", estHours: 4, target: 1, current: 0 }),
    goal({ startDate: "2026-11-25", endDate: "2026-11-25", horizon: "day", estHours: 9 }), // next week
  ];

  it("counts planned and completed hours inside the week only", () => {
    const c = weekCapacity(goals, WEEK, 20);
    expect(c.planned).toBe(7);
    expect(c.completed).toBe(3);
    expect(c.available).toBe(13);
  });

  it("weekCapacity over is planned minus capacity", () => {
    const c = weekCapacity(goals, WEEK, 5);
    expect(c.over).toBe(2);
    expect(c.available).toBe(0);
  });

  it("over is 0 when under capacity", () => {
    expect(weekCapacity(goals, WEEK, 40).over).toBe(0);
  });

  it("does not double count a parent and its children", () => {
    const parent = goal({ id: 900, horizon: "week", estHours: 10, startDate: "2026-11-16", endDate: "2026-11-22" });
    const kid = goal({ parentId: 900, horizon: "day", estHours: 2, startDate: "2026-11-17", endDate: "2026-11-17" });
    expect(weekCapacity([parent, kid], WEEK, 40).planned).toBe(2);
  });
});

describe("dayUsage", () => {
  it("dayUsage divides estimated hours by daily capacity", () => {
    const gs = [
      goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estHours: 1.5 }),
      goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estHours: 1.5 }),
    ];
    expect(dayUsage(gs, "2026-11-17", 6)).toEqual({ planned: 3, usedFraction: 0.5 });
  });

  it("zero capacity gives 0, not Infinity", () => {
    expect(dayUsage([], "2026-11-17", 0).usedFraction).toBe(0);
  });
});

describe("areas and slots", () => {
  it("has 18 slots and 10 areas", () => {
    expect(SLOTS).toHaveLength(18);
    expect(AREAS).toHaveLength(10);
  });
  it("maps areas to their default slots", () => {
    expect(defaultSlotFor("health")).toBe("fitness");
    expect(defaultSlotFor("life")).toBe("travel");
    expect(defaultSlotFor("finance")).toBe("financial-freedom");
    expect(defaultSlotFor("learn")).toBe("study");
    expect(defaultSlotFor("watch")).toBe("watch");
  });
});
