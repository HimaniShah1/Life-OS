import { describe, expect, it } from "vitest";
import { resolveToday, localDateString } from "@/lib/clientDate";
import { glanceGoals, nextTask, tasksFor, weekSummary } from "@/lib/domain/tasks";
import { formatDuration, formatMinutes } from "@/lib/domain/format";
import { goal } from "./domain/helpers";

const day = (id: number, over = {}) => goal({ id, horizon: "day", startDate: "2026-11-21", endDate: "2026-11-21", ...over });

describe("nextTask", () => {
  it("nextTask returns the first unfinished day goal for the date", () => {
    const goals = [day(1, { current: 1 }), day(2), day(3), day(4, { startDate: "2026-11-20", endDate: "2026-11-20" })];
    expect(nextTask(goals, "2026-11-21")?.id).toBe(2);
  });
  it("nextTask is null when all are done", () => {
    expect(nextTask([day(1, { current: 1 })], "2026-11-21")).toBeNull();
    expect(nextTask([], "2026-11-21")).toBeNull();
  });
  it("ignores a day goal that has sub-tasks, so a parent never shows twice", () => {
    const goals = [day(1), day(2, { parentId: 1 })];
    expect(tasksFor(goals, "2026-11-21").map((g) => g.id)).toEqual([2]);
  });
});

describe("today", () => {
  it("home reads the date from the today cookie, not the server clock", () => {
    const serverNowUtc = new Date("2026-11-21T22:30:00Z"); // already tomorrow in Auckland
    expect(resolveToday("2026-11-21", new Date("2026-11-22T06:00:00Z"))).toBe("2026-11-21");
    expect(resolveToday("2026-11-22", serverNowUtc)).toBe("2026-11-22");
  });
  it("falls back to the UTC date when the cookie is missing or junk", () => {
    const now = new Date("2026-11-21T10:00:00Z");
    expect(resolveToday(undefined, now)).toBe("2026-11-21");
    expect(resolveToday("2026-02-31", now)).toBe("2026-11-21");
    expect(resolveToday("tomorrow", now)).toBe("2026-11-21");
  });
  it("localDateString uses local fields", () => {
    expect(localDateString(new Date(2026, 10, 21, 23, 59))).toBe("2026-11-21");
  });
});

describe("week summary and glance", () => {
  it("summarises this week's week goals against time elapsed", () => {
    const goals = [
      goal({ id: 1, horizon: "week", startDate: "2026-11-16", endDate: "2026-11-22", target: 10, current: 2 }),
      goal({ id: 2, horizon: "week", startDate: "2026-11-09", endDate: "2026-11-15", target: 10, current: 10 }),
    ];
    const s = weekSummary(goals, "2026-11-21"); // day 6 of 7
    expect(s.count).toBe(1);
    expect(s.progress).toBeCloseTo(0.2);
    expect(s.status).toBe("behind");
  });
  it("is not-started with no week goals", () => {
    expect(weekSummary([], "2026-11-21").status).toBe("not-started");
  });
  it("glance lists running top-level goals, widest first, max four", () => {
    const goals = [
      goal({ id: 1, horizon: "week", startDate: "2026-11-16", endDate: "2026-11-22" }),
      goal({ id: 2, horizon: "year", startDate: "2026-01-01", endDate: "2026-12-31" }),
      goal({ id: 3, horizon: "month", startDate: "2026-10-01", endDate: "2026-10-31" }),
    ];
    expect(glanceGoals(goals, "2026-11-21").map((g) => g.id)).toEqual([2, 1]);
  });
});

describe("format", () => {
  it("formats hours and minutes", () => {
    expect(formatDuration(260)).toBe("4h 20m");
    expect(formatDuration(45)).toBe("45m");
    expect(formatDuration(120)).toBe("2h");
    expect(formatMinutes(90)).toBe("90 min");
  });
});

import { splitToday, weekLine } from "@/lib/domain/commitments";

describe("promises on Home", () => {
  it("shows only promised tasks under Today and folds the rest", () => {
    const tasks = [day(1), day(2), day(3)];
    const { promises, extras } = splitToday(tasks, new Set([1, 3]));
    expect(promises.map((t) => t.id)).toEqual([1, 3]);
    expect(extras.map((t) => t.id)).toEqual([2]);
  });
  it("reads the week line from live statuses", () => {
    const goals = [day(1, { status: "completed", current: 1 }), day(2, { status: "skipped" }), day(3), day(4, { status: "in_progress" })];
    expect(weekLine(goals, [1, 2, 3, 4, 99])).toBe("Kept 1 of 5 this week · 2 to go");
  });
});

import { checkInFor } from "@/lib/domain/commitments";

describe("evening check-in list", () => {
  it("keeps a promise marked not done on the list, but drops a not-done extra", () => {
    const goals = [day(1), day(2, { status: "skipped" }), day(3, { status: "skipped" }), day(4, { status: "dropped" })];
    const { promises, extras } = checkInFor(goals, "2026-11-21", new Set([1, 2, 4]));
    expect(promises.map((t) => t.id)).toEqual([1, 2]);
    expect(extras.map((t) => t.id)).toEqual([]);
  });
});
