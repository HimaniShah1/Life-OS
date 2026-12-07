import { describe, expect, it } from "vitest";
import { dayShare, sharedGoals } from "@/lib/domain/shares";
import { goal } from "./helpers";

// A week that runs Monday 2026-12-07 to Sunday 2026-12-13.
const dsa = (over = {}) => goal({ id: 1, horizon: "week", startDate: "2026-12-07", endDate: "2026-12-13", target: 20, unit: "problems", createdAt: "2026-12-05 10:00:00", ...over });

describe("dayShare", () => {
  it("spreads what is left over the days left, rounded up", () => {
    expect(dayShare(dsa(), 0, "2026-12-07")).toEqual({ share: 3, done: 0, leftover: 0, to: 3 });
    expect(dayShare(dsa({ current: 18 }), 18, "2026-12-13")).toMatchObject({ share: 2, to: 20 });
  });
  it("spreads a missed day over the days that remain and says what is left over", () => {
    expect(dayShare(dsa(), 0, "2026-12-08")).toMatchObject({ share: 4, leftover: 3 });
  });
  it("keeps today's share fixed while it is being done", () => {
    expect(dayShare(dsa({ current: 2 }), 0, "2026-12-07")).toMatchObject({ share: 3, done: 2, to: 3 });
    expect(dayShare(dsa({ current: 3 }), 0, "2026-12-07")).toMatchObject({ share: 3, done: 3 });
  });
  it("has nothing for a goal finished before today, or outside its dates", () => {
    expect(dayShare(dsa({ current: 20 }), 20, "2026-12-10")).toBeNull();
    expect(dayShare(dsa(), 0, "2026-12-06")).toBeNull();
    expect(dayShare(dsa(), 0, "2026-12-14")).toBeNull();
  });
  it("does not count days before the goal was added as missed", () => {
    expect(dayShare(dsa({ createdAt: "2026-12-10 09:00:00" }), 0, "2026-12-10")).toMatchObject({ share: 5, leftover: 0 });
  });
});

describe("sharedGoals", () => {
  it("takes this week's open weekly goals that have a number to divide", () => {
    const goals = [
      dsa(),
      dsa({ id: 2, target: 1 }),
      dsa({ id: 3, status: "dropped" }),
      dsa({ id: 4, startDate: "2026-12-14", endDate: "2026-12-20" }),
      goal({ id: 5, horizon: "day", startDate: "2026-12-07", endDate: "2026-12-07", target: 5 }),
      dsa({ id: 6 }),
      goal({ id: 7, parentId: 6, horizon: "day", startDate: "2026-12-07", endDate: "2026-12-07" }),
    ];
    expect(sharedGoals(goals, "2026-12-07").map((g) => g.id)).toEqual([1]);
  });
});
