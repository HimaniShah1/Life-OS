import { describe, expect, it } from "vitest";
import { todayProgress } from "@/lib/domain/dayProgress";
import { goal } from "./helpers";

const day = (date: string, over = {}) => goal({ horizon: "day", startDate: date, endDate: date, ...over });

describe("todayProgress", () => {
  it("counts every row under Today: routines, tasks, problems and shares", () => {
    const goals = [
      day("2026-12-07", { recurrenceId: 1, status: "completed" }),
      day("2026-12-07", { recurrenceId: 2 }),
      day("2026-12-07", { status: "completed" }),
    ];
    const p = todayProgress(goals, "2026-12-07", { problems: [{ done: true }, { done: false }], shares: [{ share: 1, done: 0 }] });
    expect(p).toEqual({ done: 3, total: 6, fraction: 0.5 });
  });

  it("gives part credit for a share that is part done", () => {
    const p = todayProgress([], "2026-12-07", { shares: [{ share: 4, done: 1 }] });
    expect(p).toEqual({ done: 0, total: 1, fraction: 0.25 });
  });

  it("keeps a routine marked not done in the total, and leaves out a dropped task", () => {
    const goals = [day("2026-12-07", { recurrenceId: 1, status: "skipped" }), day("2026-12-07", { status: "dropped" })];
    expect(todayProgress(goals, "2026-12-07")).toEqual({ done: 0, total: 1, fraction: 0 });
  });

  it("is empty when nothing is planned", () => {
    expect(todayProgress([], "2026-12-07")).toEqual({ done: 0, total: 0, fraction: 0 });
  });
});
