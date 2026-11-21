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

  it("reports not-started and ended", () => {
    const [n] = buildTree([goal({ ...base, current: 10 })]);
    expect(pace(n, "2025-12-31").status).toBe("not-started");
    expect(pace(n, "2026-01-11").status).toBe("ended");
  });

  it("a single-day goal has no divide by zero", () => {
    const [n] = buildTree([goal({ startDate: "2026-01-01", endDate: "2026-01-01", target: 1, current: 0, horizon: "day" })]);
    expect(Number.isFinite(pace(n, "2026-01-01").delta)).toBe(true);
  });
});
