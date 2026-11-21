import { describe, expect, it } from "vitest";
import { levelFor, streak, visibleBadges, xpEligible, xpForGoal } from "@/lib/domain/gamify";

describe("xp", () => {
  it("xp is awarded for day and week goals only", () => {
    expect(xpForGoal({ horizon: "day", estMinutes: 0 })).toBe(10);
    expect(xpForGoal({ horizon: "week", estMinutes: 120 })).toBe(30);
    expect(xpForGoal({ horizon: "month", estMinutes: 120 })).toBe(0);
    expect(xpForGoal({ horizon: "year", estMinutes: 120 })).toBe(0);
    expect(xpEligible({ horizon: "week" })).toBe(true);
  });
  it("scales with hours and never goes below the base", () => {
    expect(xpForGoal({ horizon: "day", estMinutes: 90 })).toBe(25);
    expect(xpForGoal({ horizon: "day", estMinutes: -180 })).toBe(10);
  });
});

describe("streak", () => {
  it("streak counts consecutive days with a completion and resets after a gap", () => {
    expect(streak(["2026-11-21", "2026-11-20", "2026-11-19", "2026-11-16"], "2026-11-21")).toBe(3);
    expect(streak(["2026-11-21", "2026-11-19"], "2026-11-21")).toBe(1);
  });
  it("stays alive when only yesterday is done", () => {
    expect(streak(["2026-11-20", "2026-11-19"], "2026-11-21")).toBe(2);
  });
  it("streak is 0 when today and yesterday are empty", () => {
    expect(streak(["2026-11-18"], "2026-11-21")).toBe(0);
    expect(streak([], "2026-11-21")).toBe(0);
  });
  it("counts a day once however many completions it has", () => {
    expect(streak(["2026-11-21", "2026-11-21", "2026-11-20"], "2026-11-21")).toBe(2);
  });
});

describe("levelFor", () => {
  it("levelFor 0 xp is level 1", () => {
    expect(levelFor(0)).toEqual({ level: 1, intoLevel: 0, toNext: 100 });
  });
  it("steps up at 100, then 150 more", () => {
    expect(levelFor(99).level).toBe(1);
    expect(levelFor(100)).toEqual({ level: 2, intoLevel: 0, toNext: 150 });
    expect(levelFor(250).level).toBe(3);
    expect(levelFor(249).level).toBe(2);
  });
  it("handles junk input", () => {
    expect(levelFor(-5).level).toBe(1);
    expect(levelFor(12.9).intoLevel).toBe(12);
  });
});

describe("badges", () => {
  it("badges are hidden when the gamification setting is off", () => {
    const stats = { streak: 3, level: 2, xp: 120 };
    expect(visibleBadges(false, stats)).toBeNull();
    expect(visibleBadges(true, stats)).toEqual(stats);
  });
});

import { XP_RULES } from "@/lib/domain/gamify";
describe("XP_RULES", () => {
  it("holds every number the formula uses", () => {
    expect(XP_RULES.base).toBe(10);
    expect(XP_RULES.perHour).toBe(10);
    expect(levelFor(XP_RULES.firstLevel).level).toBe(2);
  });
});
