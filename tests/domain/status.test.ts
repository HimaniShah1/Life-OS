import { describe, expect, it } from "vitest";
import { resolveStatus } from "@/lib/domain/status";

const base = { status: "planned" as const, current: 0, target: 1, actualMinutes: 0 };

describe("resolveStatus", () => {
  it("reaching the target completes a task", () => {
    expect(resolveStatus({ ...base, current: 1 })).toEqual({ status: "completed", current: 1 });
  });
  it("lowering progress on a completed task reopens it", () => {
    expect(resolveStatus({ ...base, status: "completed", current: 0 }).status).toBe("planned");
    expect(resolveStatus({ ...base, status: "completed", current: 0, actualMinutes: 10 }).status).toBe("in_progress");
  });
  it("explicit completed fills the target", () => {
    expect(resolveStatus({ ...base, target: 10, current: 3 }, "completed")).toEqual({ status: "completed", current: 10 });
  });
  it("explicit planned clears a finished task's progress", () => {
    expect(resolveStatus({ ...base, status: "completed", current: 1 }, "planned")).toEqual({ status: "planned", current: 0 });
  });
  it("dropped and skipped keep what was done", () => {
    expect(resolveStatus({ ...base, target: 10, current: 4 }, "dropped")).toEqual({ status: "dropped", current: 4 });
    expect(resolveStatus({ ...base }, "skipped").status).toBe("skipped");
  });
  it("some progress starts a planned task", () => {
    expect(resolveStatus({ ...base, target: 10, current: 2 }).status).toBe("in_progress");
  });
});
