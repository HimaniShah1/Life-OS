import { describe, expect, it } from "vitest";
import { planCarry } from "@/lib/domain/carry";
import { checkInFor } from "@/lib/domain/commitments";
import { nextTask, tasksFor } from "@/lib/domain/tasks";
import { recommendNow } from "@/lib/planning/now";
import { goal } from "./helpers";

const day = (id: number, priority: number) => goal({ id, horizon: "day", startDate: "2026-12-07", endDate: "2026-12-07", priority, sortOrder: id });

describe("priority ordering", () => {
  const goals = [day(1, 0), day(2, 1), day(3, 3), day(4, 2), day(5, 3)];
  it("lists today's tasks high first, then by the order they were added", () => {
    expect(tasksFor(goals, "2026-12-07").map((g) => g.id)).toEqual([3, 5, 4, 2, 1]);
    expect(checkInFor(goals, "2026-12-07").tasks.map((g) => g.id)).toEqual([3, 5, 4, 2, 1]);
    expect(nextTask(goals, "2026-12-07")?.id).toBe(3);
  });
  it("suggests the high priority task and says why", () => {
    const pick = recommendNow([day(1, 0), day(2, 3)], "2026-12-07", { freeMinutes: 60 });
    expect(pick?.task.id).toBe(2);
    expect(pick?.reasons).toContain("you marked it high priority");
  });
  it("stays with a task carried to next week", () => {
    expect(planCarry(day(1, 3), "2026-12-14").createNext.priority).toBe(3);
  });
});
