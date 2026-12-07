import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { goalCreate, goalPatch } from "@/lib/api/schemas";
import { createGoal, listGoals, updateGoal, ValidationError } from "@/lib/db/goals";
import { createRule, generateInstances } from "@/lib/db/recurrence";

const db = (env as unknown as { DB: D1Database }).DB;
const task = { horizon: "day" as const, title: "Call the trek company", startDate: "2026-12-07", endDate: "2026-12-07" };

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM recurrence_rules").run();
});

describe("task priority", () => {
  it("is none by default, saved on create and changed on update", async () => {
    expect((await createGoal(db, task)).priority).toBe(0);
    const high = await createGoal(db, { ...task, priority: 3 });
    expect(high.priority).toBe(3);
    expect((await updateGoal(db, high.id, { priority: 1 })).priority).toBe(1);
    expect((await updateGoal(db, high.id, { title: "Renamed" })).priority).toBe(1);
  });
  it("rejects anything but 0 to 3", async () => {
    await expect(createGoal(db, { ...task, priority: 4 })).rejects.toThrow(ValidationError);
    expect(goalCreate.safeParse({ ...task, priority: 4 }).success).toBe(false);
    expect(goalCreate.parse({ ...task, priority: 2 }).priority).toBe(2);
    expect(goalPatch.parse({ priority: 3 }).priority).toBe(3);
  });
  it("is kept by every session of a repeating task", async () => {
    await createRule(db, { title: "Gym", frequency: "daily", startDate: "2026-12-07", priority: 2 });
    await generateInstances(db, "2026-12-07");
    const made = (await listGoals(db)).filter((g) => g.title === "Gym");
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((g) => g.priority === 2)).toBe(true);
  });
});
