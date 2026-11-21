import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { listGoals } from "@/lib/db/goals";
import { createRule, endRule, generateInstances } from "@/lib/db/recurrence";
import { completeTask } from "@/lib/db/tasks";

const db = (env as unknown as { DB: D1Database }).DB;

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM recurrence_rules").run();
});

describe("recurring tasks", () => {
  it("makes one real task per occurrence, not one endless task", async () => {
    await createRule(db, { title: "DSA", frequency: "daily", startDate: "2026-11-16", estMinutes: 45 });
    expect(await generateInstances(db, "2026-11-16", "2026-11-22")).toBe(7);
    const goals = await listGoals(db);
    expect(goals).toHaveLength(7);
    expect(goals.every((g) => g.horizon === "day" && g.estMinutes === 45 && g.recurrenceId != null)).toBe(true);
  });

  it("generating again, or from two devices, makes no duplicates", async () => {
    await createRule(db, { title: "Gym", frequency: "weekdays", weekdays: [1, 2, 3, 4, 5], startDate: "2026-11-16" });
    await generateInstances(db, "2026-11-16", "2026-11-22");
    expect(await generateInstances(db, "2026-11-16", "2026-11-22")).toBe(0);
    await Promise.all([generateInstances(db, "2026-11-16", "2026-11-29"), generateInstances(db, "2026-11-16", "2026-11-29")]);
    expect((await listGoals(db)).length).toBe(10);
  });

  it("history stays accurate: finishing one day does not touch the others", async () => {
    await createRule(db, { title: "DSA", frequency: "daily", startDate: "2026-11-16" });
    await generateInstances(db, "2026-11-16", "2026-11-18");
    const [first] = await listGoals(db);
    await completeTask(db, first.id, "2026-11-16");
    const after = await listGoals(db);
    expect(after.filter((g) => g.status === "completed")).toHaveLength(1);
    expect(after.filter((g) => g.status === "planned")).toHaveLength(2);
  });

  it("ending a rule removes untouched future tasks and keeps finished and past ones", async () => {
    const rule = await createRule(db, { title: "DSA", frequency: "daily", startDate: "2026-11-16" });
    await generateInstances(db, "2026-11-16", "2026-11-22");
    const goals = await listGoals(db);
    await completeTask(db, goals[0].id, "2026-11-16");
    await endRule(db, rule.id, "2026-11-18");
    const left = (await listGoals(db)).map((g) => g.startDate);
    expect(left).toEqual(["2026-11-16", "2026-11-17", "2026-11-18"]);
    expect(await generateInstances(db, "2026-11-16", "2026-11-30")).toBe(0);
  });

  it("validates the rule", async () => {
    await expect(createRule(db, { title: "x", frequency: "weekdays", weekdays: [], startDate: "2026-11-16" })).rejects.toThrow(/weekday/);
    await expect(createRule(db, { title: "x", frequency: "daily", startDate: "2026-11-16", endDate: "2026-11-01" })).rejects.toThrow(/end date/);
  });
});
