import { describe, expect, it } from "vitest";
import { DEFAULT_WEEKLY_CAP_MINUTES, dateVerdict, parsePlan, parseQuestions, rescalePlan } from "@/lib/planning/ai";
import type { PlanInput } from "@/lib/planning/types";

const input: PlanInput = { title: "10 full pushups", moduleKey: "fitness", startDate: "2026-12-01", targetDate: "2027-01-30", level: "starting", context: "", constraints: "", budgetMinutes: null };
let n = 0;
const id = () => `id${n++}`;

describe("parseQuestions", () => {
  it("caps at five, trims, drops blanks", () => {
    expect(parseQuestions({ questions: [" a ", "", "b", "c", "d", "e", "f"] })).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("returns none for junk", () => {
    expect(parseQuestions(null)).toEqual([]);
    expect(parseQuestions({ questions: "x" })).toEqual([]);
  });
});

const good = {
  note: "About 8 weeks.",
  sessionTitle: "Pushup practice",
  sessionsPerWeek: 3,
  minutesPerSession: 15,
  stages: [
    { title: "Incline pushups", weeks: 2, test: "3 sets of 8" },
    { title: "Knee pushups", weeks: 3, test: "3 sets of 6" },
    { title: "Full pushups", weeks: 3, test: "10 in a row" },
  ],
  strategy: [{ title: "Progress slowly", detail: "Add a rep a week" }],
  doneWhen: ["10 full pushups"], metrics: ["Max reps"],
};

describe("parsePlan", () => {
  it("derives the finish date from the stages, not from the date asked for", () => {
    const p = parsePlan(good, input, id);
    expect(p.weeks).toBe(8);
    expect(p.suggestedTargetDate).toBe("2027-01-25"); // 8 weeks from 2026-12-01, last day
    expect(p.milestones.map((m) => m.dueDate)).toEqual(["2026-12-14", "2027-01-04", "2027-01-25"]);
  });
  it("makes one weekly routine and counts milestones as short check-ins, so time is never counted twice", () => {
    const p = parsePlan(good, input, id);
    expect(p.systems).toHaveLength(1);
    expect(p.systems[0]).toMatchObject({ title: "Pushup practice", perWeek: 3, minutes: 15 });
    expect(p.milestones.every((m) => m.estMinutes === 10)).toBe(true);
    const weekly = p.systems[0].perWeek * p.systems[0].minutes;
    expect(weekly).toBeLessThan(120); // about an hour a week for pushups, not twelve
  });
  it("holds an absurd routine to the default cap", () => {
    const p = parsePlan({ ...good, sessionsPerWeek: 7, minutesPerSession: 180 }, input, id);
    expect(p.systems[0].perWeek * p.systems[0].minutes).toBeLessThanOrEqual(DEFAULT_WEEKLY_CAP_MINUTES);
  });
  it("holds the routine to the person's own budget", () => {
    const p = parsePlan({ ...good, sessionsPerWeek: 4, minutesPerSession: 60 }, { ...input, budgetMinutes: 120 }, id);
    expect(p.systems[0].perWeek * p.systems[0].minutes).toBeLessThanOrEqual(120);
  });
  it("bounds weeks per stage and the whole plan", () => {
    const p = parsePlan({ ...good, stages: [{ title: "a", weeks: 999, test: "" }, { title: "b", weeks: 999, test: "" }, { title: "c", weeks: 999, test: "" }, { title: "d", weeks: 999, test: "" }, { title: "e", weeks: 999, test: "" }] }, input, id);
    expect(p.weeks).toBeLessThanOrEqual(104);
  });
  it("rejects a plan with fewer than two stages", () => {
    expect(() => parsePlan({ ...good, stages: [good.stages[0]] }, input, id)).toThrow();
    expect(() => parsePlan("nope", input, id)).toThrow();
  });
});

describe("rescalePlan", () => {
  it("moves milestone dates to the new finish, keeping order and ending on it", () => {
    const p = parsePlan(good, input, id);
    const r = rescalePlan(p, input.startDate, p.suggestedTargetDate!, "2027-03-01");
    expect(r.milestones.at(-1)!.dueDate).toBe("2027-03-01");
    const dates = r.milestones.map((m) => m.dueDate);
    expect([...dates].sort()).toEqual(dates);
  });
});

describe("dateVerdict", () => {
  it("says a date well short of the estimate is tight, with the gap in weeks", () => {
    expect(dateVerdict("2026-12-01", "2027-02-01", 16)).toEqual({ kind: "sooner", weeks: 7 });
  });
  it("accepts a date near the estimate", () => {
    expect(dateVerdict("2026-12-01", "2027-03-22", 16).kind).toBe("fine");
  });
  it("notes a date far beyond the estimate", () => {
    expect(dateVerdict("2026-12-01", "2027-12-01", 16).kind).toBe("later");
  });
});
