import { describe, expect, it } from "vitest";
import { buildTree, pace } from "@/lib/domain/progress";
import { goal } from "./helpers";

describe("progress", () => {
  it("leaf progress is current over target", () => {
    const [n] = buildTree([goal({ id: 1, target: 10, current: 4 })]);
    expect(n.progress).toBeCloseTo(0.4);
  });

  it("target zero gives progress 0", () => {
    const [a, b] = buildTree([goal({ target: 0, current: 5 }), goal({ target: -3, current: 1 })]);
    expect(a.progress).toBe(0);
    expect(b.progress).toBe(0);
  });

  it("parent progress is average of children", () => {
    const [p] = buildTree([
      goal({ id: 100, horizon: "month" }),
      goal({ id: 101, parentId: 100, target: 10, current: 10 }),
      goal({ id: 102, parentId: 100, target: 10, current: 0 }),
    ]);
    expect(p.children).toHaveLength(2);
    expect(p.progress).toBeCloseTo(0.5);
  });

  it("caps leaf progress at 1", () => {
    const [n] = buildTree([goal({ target: 2, current: 9 })]);
    expect(n.progress).toBe(1);
  });
});

describe("pace", () => {
  const base = { startDate: "2026-01-01", endDate: "2026-01-10", target: 100 };

  it("pace status is on-track within 10 points", () => {
    const [n] = buildTree([goal({ ...base, current: 55 })]);
    expect(pace(n, "2026-01-05").status).toBe("on-track"); // 50% elapsed, 55% done
  });

  it("pace behind at 71% elapsed 64% done is -7 points and on-track", () => {
    // 7 of 10 days elapsed is 70%; use a 14-day span so 10 days is 71.4%
    const [n] = buildTree([goal({ startDate: "2026-01-01", endDate: "2026-01-14", target: 100, current: 64 })]);
    const p = pace(n, "2026-01-10");
    expect(Math.round(p.delta * 100)).toBe(-7);
    expect(p.status).toBe("on-track");
  });

  it("is behind more than 10 points down and ahead more than 10 up", () => {
    const [low] = buildTree([goal({ ...base, current: 20 })]);
    const [high] = buildTree([goal({ ...base, current: 90 })]);
    expect(pace(low, "2026-01-05").status).toBe("behind");
    expect(pace(high, "2026-01-05").status).toBe("ahead");
  });

  it("reports not-started and overdue", () => {
    const [n] = buildTree([goal({ ...base, current: 10 })]);
    expect(pace(n, "2025-12-31").status).toBe("not-started");
    expect(pace(n, "2026-01-11").status).toBe("overdue");
  });

  it("a single-day goal has no divide by zero", () => {
    const [n] = buildTree([goal({ startDate: "2026-01-01", endDate: "2026-01-01", target: 1, current: 0, horizon: "day" })]);
    expect(Number.isFinite(pace(n, "2026-01-01").delta)).toBe(true);
  });
});

describe("calculateProgress", () => {
  it("a parent with children at 100, 100, 50 and 0 is 62.5%", () => {
    const [p] = buildTree([
      goal({ id: 200, horizon: "month" }),
      goal({ id: 201, parentId: 200, target: 10, current: 10 }),
      goal({ id: 202, parentId: 200, target: 10, current: 10 }),
      goal({ id: 203, parentId: 200, target: 10, current: 5 }),
      goal({ id: 204, parentId: 200, target: 10, current: 0 }),
    ]);
    expect(p.progress).toBeCloseTo(0.625);
  });

  it("rolls up through year, month, week and day", () => {
    const [y] = buildTree([
      goal({ id: 300, horizon: "year" }),
      goal({ id: 301, parentId: 300, horizon: "month" }),
      goal({ id: 302, parentId: 301, horizon: "week" }),
      goal({ id: 303, parentId: 302, horizon: "day", status: "completed", current: 1 }),
      goal({ id: 304, parentId: 302, horizon: "day" }),
    ]);
    expect(y.progress).toBeCloseTo(0.5);
  });

  it("a dropped task with nothing done leaves the plan, so it does not drag progress down", () => {
    const [p] = buildTree([
      goal({ id: 400, horizon: "week" }),
      goal({ id: 401, parentId: 400, horizon: "day", status: "completed", current: 1 }),
      goal({ id: 402, parentId: 400, horizon: "day", status: "dropped" }),
    ]);
    expect(p.progress).toBe(1);
  });

  it("a completed goal reads as completed, not ahead", () => {
    const [n] = buildTree([goal({ startDate: "2026-01-01", endDate: "2026-01-10", status: "completed", current: 1 })]);
    expect(pace(n, "2026-01-03").status).toBe("completed");
  });

  it("42% done against 60% expected is behind by 18", () => {
    const [n] = buildTree([goal({ startDate: "2026-01-01", endDate: "2026-01-10", target: 100, current: 42 })]);
    const p = pace(n, "2026-01-06");
    expect(Math.round(p.delta * 100)).toBe(-18);
    expect(p.status).toBe("behind");
  });
});
