import { describe, expect, it } from "vitest";
import { fitPlan, ruleWeeklyMinutes } from "@/lib/planning/fit";
import { generatePlan, levelsFor } from "@/lib/planning/generate";
import { recommendNow } from "@/lib/planning/now";
import { MODULES, moduleForArea } from "@/lib/modules";
import type { PlanInput } from "@/lib/planning/types";
import { goal } from "./helpers";

let n = 0;
const id = () => `id${++n}`;
const input = (over: Partial<PlanInput> = {}): PlanInput => ({
  title: "Speak at a tech conference", moduleKey: "social", startDate: "2026-11-23", targetDate: "2027-05-23",
  level: "some", context: "", constraints: "", budgetMinutes: null, ...over,
});

describe("generatePlan", () => {
  it("is deterministic: same input, same plan", () => {
    n = 0; const a = generatePlan(input(), id);
    n = 0; const b = generatePlan(input(), id);
    expect(a).toEqual(b);
  });
  it("puts milestones in order inside the window, the last on the target date", () => {
    const p = generatePlan(input(), id);
    const dates = p.milestones.map((m) => m.dueDate);
    expect([...dates].sort()).toEqual(dates);
    expect(dates[dates.length - 1]).toBe("2027-05-23");
    expect(dates[0] >= "2026-11-23").toBe(true);
  });
  it("experienced people skip foundation work and need less time", () => {
    const some = generatePlan(input(), id);
    const pro = generatePlan(input({ level: "experienced" }), id);
    expect(pro.milestones.length).toBe(some.milestones.length - 1);
    expect(pro.milestones[0].estMinutes).toBeLessThan(some.milestones.find((m) => m.title === pro.milestones[0].title)!.estMinutes);
  });
  it("every module makes a plan with strategy, milestones and a done-when", () => {
    for (const m of MODULES) {
      const p = generatePlan(input({ moduleKey: m.key }), id);
      expect(p.strategy.length).toBeGreaterThan(0);
      expect(p.milestones.length).toBeGreaterThan(0);
      expect(p.doneWhen.length).toBeGreaterThan(0);
    }
  });
  it("a one week target still gets increasing, valid dates", () => {
    const p = generatePlan(input({ targetDate: "2026-11-27" }), id);
    const dates = p.milestones.map((m) => m.dueDate);
    expect([...dates].sort()).toEqual(dates);
    expect(dates.every((d) => d >= "2026-11-23" && d <= "2026-11-27")).toBe(true);
  });
  it("picks levels from the span", () => {
    expect(levelsFor("2026-01-01", "2026-12-31")).toEqual({ goal: "year", milestone: "month" });
    expect(levelsFor("2026-11-01", "2026-12-31")).toEqual({ goal: "month", milestone: "week" });
    expect(levelsFor("2026-11-23", "2026-11-27")).toEqual({ goal: "week", milestone: "day" });
  });
});

describe("module matching", () => {
  it("maps life areas to modules and falls back to the general plan", () => {
    expect(moduleForArea("Career").key).toBe("career");
    expect(moduleForArea("Health").key).toBe("fitness");
    expect(moduleForArea("Learn").key).toBe("learning");
    expect(moduleForArea("Unknown thing").key).toBe("generic");
    expect(moduleForArea(undefined).key).toBe("generic");
  });
});

describe("fitPlan", () => {
  const base = () => {
    const p = generatePlan(input({ moduleKey: "career" }), id);
    return { systems: p.systems, milestones: p.milestones, startDate: "2026-11-23", targetDate: "2027-05-23", existing: [], capacityMinutes: 12 * 60, budgetMinutes: null };
  };
  it("flags a plan above capacity with the numbers and ways out", () => {
    const f = fitPlan({ ...base(), capacityMinutes: 4 * 60 });
    expect(f.ok).toBe(false);
    expect(f.over).toBeGreaterThan(0);
    expect(f.suggestions.length).toBeGreaterThan(1);
  });
  it("is ok when there is room", () => {
    const f = fitPlan({ ...base(), capacityMinutes: 40 * 60 });
    expect(f.ok).toBe(true);
    expect(f.suggestions).toEqual([]);
  });
  it("counts what is already committed and the goal's own budget", () => {
    const wide = fitPlan({ ...base(), capacityMinutes: 40 * 60 });
    const busy = fitPlan({ ...base(), capacityMinutes: 40 * 60, existing: [{ title: "Gym", weeklyMinutes: 38 * 60 }] });
    expect(busy.available).toBe(2 * 60);
    expect(busy.over).toBeGreaterThan(wide.over);
    expect(fitPlan({ ...base(), capacityMinutes: 40 * 60, budgetMinutes: 60 }).available).toBe(60);
  });
  it("disabled systems do not count", () => {
    const b = base();
    const off = fitPlan({ ...b, systems: b.systems.map((s) => ({ ...s, enabled: false })) });
    expect(off.systemsWeekly).toBe(0);
  });
  it("weekly minutes for a rule by frequency", () => {
    expect(ruleWeeklyMinutes({ frequency: "daily", weekdays: [], estMinutes: 10 })).toBe(70);
    expect(ruleWeeklyMinutes({ frequency: "weekdays", weekdays: [1, 3], estMinutes: 30 })).toBe(60);
    expect(ruleWeeklyMinutes({ frequency: "weekly", weekdays: [1], estMinutes: 45 })).toBe(45);
  });
});

describe("recommendNow", () => {
  const T = "2026-11-23";
  const day = (o: Parameters<typeof goal>[0]) => goal({ horizon: "day", startDate: T, endDate: T, estMinutes: 60, ...o });
  it("returns null when nothing is due", () => {
    expect(recommendNow([], T, { freeMinutes: 120 })).toBeNull();
    expect(recommendNow([day({ id: 1, startDate: "2026-11-30", endDate: "2026-11-30" })], T, { freeMinutes: 120 })).toBeNull();
  });
  it("prefers the task that slipped from earlier", () => {
    const pick = recommendNow([day({ id: 1, title: "fresh" }), day({ id: 2, title: "slipped", startDate: "2026-11-21", endDate: "2026-11-21" })], T, { freeMinutes: 120 });
    expect(pick?.task.title).toBe("slipped");
    expect(pick?.reasons.join(" ")).toMatch(/late|slipped/);
  });
  it("prefers a task under a goal that is behind", () => {
    const behind = goal({ id: 10, horizon: "year", startDate: "2026-01-01", endDate: "2026-12-31", title: "Behind goal" });
    const fine = goal({ id: 11, horizon: "year", startDate: "2026-01-01", endDate: "2026-12-31", title: "Fine goal", target: 1, current: 1, status: "completed" });
    const a = day({ id: 1, parentId: 11, title: "under fine" });
    const b = day({ id: 2, parentId: 10, title: "under behind" });
    expect(recommendNow([behind, fine, a, b], T, { freeMinutes: 120 })?.task.title).toBe("under behind");
  });
  it("offers only the time that is left today, and only the remaining part of a task", () => {
    const t = day({ id: 1, estMinutes: 90, actualMinutes: 30 });
    expect(recommendNow([t], T, { freeMinutes: 300 })?.minutes).toBe(60);
    expect(recommendNow([day({ id: 2, estMinutes: 90 })], T, { freeMinutes: 40 })?.minutes).toBe(40);
  });
});
