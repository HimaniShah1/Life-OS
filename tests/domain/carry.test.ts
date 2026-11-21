import { describe, expect, it } from "vitest";
import { carryRemainder } from "@/lib/domain/carry";
import { overPlannedWarning, weekCapacity } from "@/lib/domain/capacity";
import { isoWeek } from "@/lib/domain/dates";
import { goal } from "./helpers";

const NEXT = "2026-11-23";

describe("carryRemainder", () => {
  it("nothing done moves the goal to next week", () => {
    const r = carryRemainder(goal({ id: 5, current: 0, parentId: 2 }), NEXT);
    expect(r).toEqual({ move: { startDate: "2026-11-23", endDate: "2026-11-29", parentId: 2 } });
  });

  it("partly done closes this week at what was done and carries only the remainder", () => {
    const g = goal({ id: 6, target: 10, current: 4, unit: "pages", estHours: 5 });
    const r = carryRemainder(g, NEXT);
    if (!("createNext" in r)) throw new Error("expected createNext");
    expect(r.closeThis).toEqual({ target: 4, estHours: 2 });
    expect(r.createNext.target).toBe(6);
    expect(r.createNext.estHours).toBe(3);
    expect(r.createNext.current).toBe(0);
    expect(r.createNext.unit).toBe("pages");
    expect(r.createNext.startDate).toBe("2026-11-23");
    expect(r.createNext.clientOpId).toBe("carry:6:2026-11-23");
  });

  it("estimated hours carry in proportion to the remainder", () => {
    const r = carryRemainder(goal({ target: 4, current: 1, estHours: 4 }), NEXT);
    if (!("createNext" in r)) throw new Error("expected createNext");
    expect(r.createNext.estHours).toBe(3);
    const odd = carryRemainder(goal({ target: 3, current: 1, estHours: 1 }), NEXT);
    if (!("createNext" in odd)) throw new Error("expected createNext");
    expect(odd.createNext.estHours).toBe(0.75);
  });

  it("a day task moves to next Monday and leaves its week container", () => {
    const r = carryRemainder(goal({ horizon: "day", parentId: 9, startDate: "2026-11-18", endDate: "2026-11-18" }), NEXT);
    expect(r).toEqual({ move: { startDate: NEXT, endDate: NEXT, parentId: null } });
  });
});

describe("over-planned warning", () => {
  const goals = [
    goal({ horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17", estHours: 10, current: 1 }),
    goal({ horizon: "day", startDate: "2026-11-18", endDate: "2026-11-18", estHours: 4 }),
  ];
  it("over-planned warning shows when planned exceeds capacity", () => {
    const c = weekCapacity(goals, "2026-11-16", 12);
    expect(overPlannedWarning(c)).toBe("You overplanned by 2h. Your execution rate was 71%.");
  });
  it("no warning when the week fits", () => {
    expect(overPlannedWarning(weekCapacity(goals, "2026-11-16", 20))).toBeNull();
  });
});

describe("isoWeek", () => {
  it("matches the package: Nov 17 2025-style Monday weeks", () => {
    expect(isoWeek("2026-11-21")).toBe(47);
    expect(isoWeek("2026-01-01")).toBe(1);
    expect(isoWeek("2027-01-03")).toBe(53);
  });
});
