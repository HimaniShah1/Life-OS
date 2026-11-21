import { describe, expect, it } from "vitest";
import { completedDays } from "@/lib/domain/history";

describe("completedDays", () => {
  it("counts the day of a completion", () => {
    expect([...completedDays([{ kind: "completed", goalId: 1, day: "2026-11-21" }])]).toEqual(["2026-11-21"]);
  });
  it("a task reopened after it was completed no longer counts", () => {
    const ev = [{ kind: "reopened", goalId: 1, day: "2026-11-22" }, { kind: "completed", goalId: 1, day: "2026-11-21" }];
    expect(completedDays(ev).size).toBe(0);
  });
  it("completed again after a reopen counts on the new day", () => {
    const ev = [{ kind: "completed", goalId: 1, day: "2026-11-23" }, { kind: "reopened", goalId: 1, day: "2026-11-22" }, { kind: "completed", goalId: 1, day: "2026-11-21" }];
    expect([...completedDays(ev)]).toEqual(["2026-11-23"]);
  });
  it("drops, carries and skips are not work done", () => {
    expect(completedDays([{ kind: "dropped", goalId: 1, day: "2026-11-21" }, { kind: "carried", goalId: 2, day: "2026-11-21" }]).size).toBe(0);
  });
});
