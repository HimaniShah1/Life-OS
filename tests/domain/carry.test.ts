import { describe, expect, it } from "vitest";
import { planCarry } from "@/lib/domain/carry";
import { overPlannedWarning, weekCapacity } from "@/lib/domain/capacity";
import { isoWeek } from "@/lib/domain/dates";
import { goal } from "./helpers";

const NEXT = "2026-11-23";

describe("planCarry", () => {
  it("planned 90 and done 30 carries 60, not 90", () => {
    const r = planCarry(goal({ id: 5, horizon: "day", estMinutes: 90, actualMinutes: 30, startDate: "2026-11-18", endDate: "2026-11-18" }), NEXT);
    expect(r.remainingMinutes).toBe(60);
    expect(r.createNext.estMinutes).toBe(60);
    expect(r.closeThis).toMatchObject({ status: "carried_forward", estMinutes: 30 });
  });

  it("nothing done carries the full time and marks the old one carried forward", () => {
    const r = planCarry(goal({ id: 7, estMinutes: 45, parentId: 2 }), NEXT);
    expect(r.remainingMinutes).toBe(45);
    expect(r.closeThis).toEqual({ status: "carried_forward" });
    expect(r.createNext).toMatchObject({ parentId: 2, startDate: NEXT, endDate: "2026-11-29", carriedFromId: 7, estMinutes: 45 });
  });

  it("a measurable goal carries the remaining amount and the matching share of time", () => {
    const r = planCarry(goal({ id: 6, target: 10, current: 4, unit: "pages", estMinutes: 300 }), NEXT);
    expect(r.remainingMinutes).toBe(180);
    expect(r.closeThis).toMatchObject({ status: "carried_forward", target: 4, current: 4, estMinutes: 120 });
    expect(r.createNext).toMatchObject({ target: 6, current: 0, unit: "pages", estMinutes: 180, clientOpId: "carry:6:2026-11-23" });
  });

  it("a day task moves to next week's first day and leaves its week container", () => {
    const r = planCarry(goal({ horizon: "day", parentId: 9, startDate: "2026-11-18", endDate: "2026-11-18", estMinutes: 20 }), NEXT);
    expect(r.createNext).toMatchObject({ parentId: null, startDate: NEXT, endDate: NEXT });
  });

  it("the operation id is fixed, so carrying twice cannot make two tasks", () => {
    const g = goal({ id: 11, estMinutes: 60 });
    expect(planCarry(g, NEXT).createNext.clientOpId).toBe(planCarry(g, NEXT).createNext.clientOpId);
  });
});

describe("over-planned warning", () => {
  const goals = [
    goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estMinutes: 600, current: 1 }),
    goal({ horizon: "day", startDate: "2026-11-18", endDate: "2026-11-18", estMinutes: 240 }),
  ];
  it("shows when planned exceeds capacity", () => {
    const c = weekCapacity(goals, "2026-11-16", 12 * 60);
    expect(overPlannedWarning(c)).toBe("You overplanned by 2h. Your execution rate was 71%.");
  });
  it("is null when the week fits", () => {
    expect(overPlannedWarning(weekCapacity(goals, "2026-11-16", 20 * 60))).toBeNull();
  });
});

describe("isoWeek", () => {
  it("matches the package: Monday weeks", () => {
    expect(isoWeek("2026-11-21")).toBe(47);
    expect(isoWeek("2026-01-01")).toBe(1);
    expect(isoWeek("2027-01-03")).toBe(53);
  });
});
