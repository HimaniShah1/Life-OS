import { describe, expect, it } from "vitest";
import { detectPatterns, monthFacts, weekFacts, type WeekRecord } from "@/lib/domain/patterns";
import { goal } from "./helpers";
import { addDays } from "@/lib/domain/dates";

const TODAY = "2026-12-14";
const week = (weekStart: string, committed: number, kept: number, over: Partial<WeekRecord> = {}): WeekRecord => ({
  weekStart, limit: committed, committed, kept,
  items: Array.from({ length: committed }, (_, i) => ({ goalId: i + 1, title: `t${i}`, recurrenceId: null, kept: i < kept })),
  ...over,
});
const keys = (f: { key: string }[]) => f.map((x) => x.key);
const run = (over: Partial<Parameters<typeof detectPatterns>[0]> = {}) =>
  detectPatterns({ goals: [], weeks: [], today: TODAY, lastCheckIn: TODAY, ...over });

describe("absent", () => {
  it("fires after a whole week with no check-ins", () => {
    const f = run({ lastCheckIn: "2026-11-23" });
    expect(f[0]).toMatchObject({ key: "absent", numbers: { weeks: 3 } });
  });
  it("stays quiet under a week", () => expect(keys(run({ lastCheckIn: "2026-12-08" }))).not.toContain("absent"));
});

describe("goal hopping", () => {
  const made = (id: number, created: string, completedAt: string | null = null) =>
    goal({ id, horizon: "month", createdAt: `${created} 10:00:00`, completedAt, status: completedAt ? "completed" : "planned", startDate: "2026-12-01", endDate: "2026-12-31" });
  it("fires when more goals were added than finished in 28 days, at least 2 added", () => {
    const f = run({ goals: [made(1, "2026-12-01"), made(2, "2026-12-10")] });
    expect(f.find((x) => x.key === "goal_hopping")).toMatchObject({ numbers: { added: 2, finished: 0 } });
  });
  it("stays quiet with only one added", () => expect(keys(run({ goals: [made(1, "2026-12-01")] }))).not.toContain("goal_hopping"));
  it("ignores goals added more than 28 days ago", () =>
    expect(keys(run({ goals: [made(1, "2026-11-10"), made(2, "2026-11-12")] }))).not.toContain("goal_hopping"));
});

describe("weekly goals are promises, not projects", () => {
  it("never count toward goal hopping, open fronts or stalled goals", () => {
    const wk = (id: number) => goal({ id, horizon: "week", createdAt: "2026-12-05 10:00:00", startDate: "2026-11-23", endDate: "2026-12-20" });
    const k = keys(run({ goals: [wk(1), wk(2), wk(3), wk(4), wk(5)] }));
    expect(k).not.toContain("goal_hopping");
    expect(k).not.toContain("open_fronts");
    expect(k).not.toContain("stalled_goal");
  });
});

describe("too many open fronts", () => {
  const top = (id: number, current = 0) => goal({ id, horizon: "month", target: 10, current, startDate: "2026-12-01", endDate: "2026-12-31" });
  it("fires with more than 3 open goals, most under 25%", () => {
    expect(keys(run({ goals: [top(1), top(2), top(3), top(4, 9)] }))).toContain("open_fronts");
  });
  it("stays quiet with 3 open goals", () => expect(keys(run({ goals: [top(1), top(2), top(3)] }))).not.toContain("open_fronts"));
});

describe("stalled goal", () => {
  it("fires when an open goal running 14+ days has had no completed task for 14 days", () => {
    const g = goal({ id: 1, horizon: "month", title: "Learn Spanish", startDate: "2026-11-01", endDate: "2026-12-31" });
    const t = goal({ id: 2, horizon: "day", parentId: 1, status: "completed", current: 1, completedAt: "2026-11-20 09:00:00", startDate: "2026-11-20", endDate: "2026-11-20" });
    expect(run({ goals: [g, t] }).find((x) => x.key === "stalled_goal")?.text).toContain("Learn Spanish");
  });
  it("stays quiet when a task was finished in the last 14 days", () => {
    const g = goal({ id: 1, horizon: "month", startDate: "2026-11-01", endDate: "2026-12-31" });
    const t = goal({ id: 2, horizon: "day", parentId: 1, status: "completed", current: 1, completedAt: "2026-12-05 09:00:00", startDate: "2026-12-05", endDate: "2026-12-05" });
    expect(keys(run({ goals: [g, t] }))).not.toContain("stalled_goal");
  });
});

describe("skipped routine", () => {
  // Gym, 5 sessions a week (Mon–Fri), in the three weeks before TODAY. `done` sessions kept each week.
  const gymWeeks = (done: [number, number, number]) => {
    const starts = ["2026-12-07", "2026-11-30", "2026-11-23"];
    const goals = starts.flatMap((ws, w) => [0, 1, 2, 3, 4].map((d) => {
      const date = addDays(ws, d);
      const kept = d < done[w];
      return goal({ id: w * 10 + d + 1, horizon: "day", title: "Gym", recurrenceId: 7, startDate: date, endDate: date, status: kept ? "completed" : "skipped", current: kept ? 1 : 0 });
    }));
    return { goals, weeks: starts.map((ws) => week(ws, 0, 0)) };
  };
  it("fires when a routine kept under half its sessions 3 weeks running", () => {
    const f = run(gymWeeks([2, 1, 0])).find((x) => x.key === "skipped_routine");
    expect(f?.text).toBe("Gym: under half its sessions kept, 3 weeks running.");
  });
  it("stays quiet when one of the 3 weeks kept at least half", () => {
    expect(keys(run(gymWeeks([2, 3, 0])))).not.toContain("skipped_routine");
  });
  it("needs 3 closed weeks", () => {
    const { goals, weeks } = gymWeeks([0, 0, 0]);
    expect(keys(run({ goals, weeks: weeks.slice(0, 2) }))).not.toContain("skipped_routine");
  });
});

describe("deadline at risk", () => {
  it("fires for a goal behind pace ending within 30 days", () => {
    const g = goal({ id: 1, horizon: "month", title: "Trek ready", target: 10, current: 1, startDate: "2026-11-15", endDate: "2026-12-28" });
    expect(run({ goals: [g] }).find((x) => x.key === "deadline_at_risk")).toMatchObject({ numbers: { days: 14 } });
  });
  it("ignores weekly goals: they are the promises, scored on Sunday", () => {
    const g = goal({ id: 1, horizon: "week", title: "Update resume", startDate: "2026-12-07", endDate: "2026-12-13" });
    expect(keys(run({ goals: [g], today: "2026-12-08" }))).not.toContain("deadline_at_risk");
  });
  it("stays quiet when the deadline is more than 30 days out", () => {
    const g = goal({ id: 1, horizon: "year", target: 10, current: 1, startDate: "2026-01-01", endDate: "2027-03-31" });
    expect(keys(run({ goals: [g] }))).not.toContain("deadline_at_risk");
  });
});

describe("overcommitting", () => {
  it("fires after 2 full weeks kept under half", () => {
    expect(keys(run({ weeks: [week("2026-12-07", 6, 2), week("2026-11-30", 6, 2)] }))).toContain("overcommitting");
  });
  it("stays quiet when one of them was kept at half", () => {
    expect(keys(run({ weeks: [week("2026-12-07", 6, 3), week("2026-11-30", 6, 2)] }))).not.toContain("overcommitting");
  });
});

describe("trend", () => {
  it("reports a falling kept rate", () => {
    const f = run({ weeks: [week("2026-12-07", 10, 3), week("2026-11-30", 10, 5), week("2026-11-23", 10, 8)] });
    expect(f.find((x) => x.key === "trend")).toMatchObject({ numbers: { direction: "falling" } });
  });
});

describe("priority and periods", () => {
  it("orders absent before deadline at risk before goal hopping", () => {
    const risk = goal({ id: 1, horizon: "month", target: 10, current: 1, startDate: "2026-11-15", endDate: "2026-12-28", createdAt: "2026-12-01 10:00:00" });
    const g2 = goal({ id: 2, horizon: "month", createdAt: "2026-12-02 10:00:00", startDate: "2026-12-01", endDate: "2027-02-28" });
    expect(keys(run({ goals: [risk, g2], lastCheckIn: "2026-11-23" })).slice(0, 3)).toEqual(["absent", "deadline_at_risk", "goal_hopping"]);
  });
  it("a week review carries the week's score and next limit", () => {
    const f = weekFacts({ goals: [], weeks: [week("2026-12-07", 7, 3)], today: TODAY, lastCheckIn: TODAY, weekStart: "2026-12-07", nextLimit: 4 });
    expect(f).toMatchObject({ kind: "week", periodStart: "2026-12-07", score: { committed: 7, kept: 3 }, nextLimit: 4 });
  });
  it("a month review counts only weeks that start in the month", () => {
    const weeks = [week("2026-12-28", 5, 5), week("2026-12-07", 7, 3), week("2026-11-30", 4, 4)];
    const f = monthFacts({ goals: [], weeks, today: "2027-01-02", lastCheckIn: "2027-01-02", monthStart: "2026-12-01" });
    expect(f.weekScores.map((w) => w.weekStart)).toEqual(["2026-12-07", "2026-12-28"]);
    expect(f.score).toEqual({ committed: 12, kept: 8 });
  });
});
