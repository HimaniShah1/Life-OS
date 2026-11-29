import { describe, expect, it } from "vitest";
import { parsePlan, parseQuestions } from "@/lib/planning/ai";
import type { PlanInput } from "@/lib/planning/types";

const input: PlanInput = { title: "10 pushups", moduleKey: "fitness", startDate: "2026-12-01", targetDate: "2027-01-30", level: "starting", context: "", constraints: "", budgetMinutes: null };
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

describe("parsePlan", () => {
  const good = {
    note: "Realistic.",
    strategy: [{ title: "Incline", detail: "Hands on a bench" }],
    milestones: [
      { title: "Last", dayOffset: 999, estMinutes: 100 },
      { title: "First", dayOffset: -5, estMinutes: 50.6 },
    ],
    systems: [{ title: "Pushup practice", perWeek: 12, minutes: 15 }],
    doneWhen: ["10 full pushups"], metrics: ["Max reps"],
  };
  it("clamps offsets into the window, sorts, and computes dates", () => {
    const p = parsePlan(good, input, id);
    expect(p.milestones.map((m) => m.title)).toEqual(["First", "Last"]);
    expect(p.milestones[0].dueDate).toBe("2026-12-01");
    expect(p.milestones[1].dueDate).toBe("2027-01-30");
    expect(p.milestones[0].estMinutes).toBe(51);
  });
  it("bounds weekly frequency", () => {
    expect(parsePlan(good, input, id).systems[0].perWeek).toBe(7);
  });
  it("rejects a plan with fewer than two milestones", () => {
    expect(() => parsePlan({ ...good, milestones: [good.milestones[0]] }, input, id)).toThrow();
    expect(() => parsePlan("nope", input, id)).toThrow();
  });
});
