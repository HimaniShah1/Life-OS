import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { listActivity } from "@/lib/db/activity";
import { createGoal, getGoal, listGoals } from "@/lib/db/goals";
import { carryTask, completeTask, dropTask, reopenTask, skipTask, startTask, updateGoalTracked } from "@/lib/db/tasks";
import { buildTree } from "@/lib/domain/progress";
import { calculateCapacity } from "@/lib/domain/capacity";

const db = (env as unknown as { DB: D1Database }).DB;
const D = "2026-11-19";
const NEXT = "2026-11-23";
const day = (over: Record<string, unknown> = {}) =>
  createGoal(db, { horizon: "day", title: "Build retry system", startDate: "2026-11-18", endDate: "2026-11-18", estMinutes: 90, ...over } as never);

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM activity_events").run();
});

describe("task states", () => {
  it("moves through planned, in progress, completed and back", async () => {
    const t = await day();
    expect(t.status).toBe("planned");
    expect((await startTask(db, t.id, D)).status).toBe("in_progress");
    const done = await completeTask(db, t.id, D);
    expect(done).toMatchObject({ status: "completed", current: 1 });
    expect(done.completedAt).not.toBeNull();
    expect((await reopenTask(db, t.id, D)).status).toBe("planned");
  });

  it("skipped and dropped are different from incomplete and keep the goal", async () => {
    const a = await skipTask(db, (await day()).id, D);
    const b = await dropTask(db, (await day()).id, D);
    expect(a.status).toBe("skipped");
    expect(b.status).toBe("dropped");
    expect(await listGoals(db)).toHaveLength(2);
  });

  it("dropping a parent drops its unfinished children and leaves finished ones alone", async () => {
    const week = await createGoal(db, { horizon: "week", title: "w", startDate: "2026-11-16", endDate: "2026-11-22" });
    const done = await day({ parentId: week.id });
    await completeTask(db, done.id, D);
    const open = await day({ parentId: week.id });
    await dropTask(db, week.id, D);
    expect((await getGoal(db, week.id))!.status).toBe("dropped");
    expect((await getGoal(db, done.id))!.status).toBe("completed");
    expect((await getGoal(db, open.id))!.status).toBe("dropped");
  });
});

describe("completing a task updates everything above it", () => {
  it("day, week, month and year progress follow without anyone editing a parent", async () => {
    const year = await createGoal(db, { horizon: "year", title: "y", startDate: "2026-01-01", endDate: "2026-12-31" });
    const month = await createGoal(db, { horizon: "month", title: "m", parentId: year.id, startDate: "2026-11-01", endDate: "2026-11-30" });
    const week = await createGoal(db, { horizon: "week", title: "w", parentId: month.id, startDate: "2026-11-16", endDate: "2026-11-22" });
    const a = await day({ parentId: week.id });
    await day({ parentId: week.id });
    await completeTask(db, a.id, D);
    const [y] = buildTree(await listGoals(db));
    expect(y.progress).toBeCloseTo(0.5);
    expect(y.children[0].progress).toBeCloseTo(0.5);
    expect(y.children[0].children[0].progress).toBeCloseTo(0.5);
  });
});

describe("carry and drop at the weekly review", () => {
  it("planned 90, done 30: carries 60 into next week and keeps the 30", async () => {
    const t = await day();
    await updateGoalTracked(db, t.id, { actualMinutes: 30 }, D);
    const { closed, next } = await carryTask(db, t.id, D, NEXT);
    expect(next).toMatchObject({ estMinutes: 60, startDate: NEXT, endDate: NEXT, status: "planned", carriedFromId: t.id, parentId: null });
    expect(closed).toMatchObject({ status: "carried_forward", estMinutes: 30 });
    const week = calculateCapacity(await listGoals(db), "2026-11-16", 600);
    expect(week).toMatchObject({ planned: 30, completed: 30, remaining: 0 });
    const nextWeek = calculateCapacity(await listGoals(db), NEXT, 600);
    expect(nextWeek.planned).toBe(60);
  });

  it("carrying twice makes one next-week task", async () => {
    const t = await day();
    await carryTask(db, t.id, D, NEXT);
    const again = await carryTask(db, t.id, D, NEXT);
    expect(again.next?.estMinutes).toBe(90);
    expect((await listGoals(db)).filter((g) => g.carriedFromId === t.id)).toHaveLength(1);
  });

  it("nothing done carries the whole time", async () => {
    const { next } = await carryTask(db, (await day()).id, D, NEXT);
    expect(next?.estMinutes).toBe(90);
  });

  it("a finished task cannot be carried, and carrying must go forward", async () => {
    const t = await day();
    await completeTask(db, t.id, D);
    await expect(carryTask(db, t.id, D, NEXT)).rejects.toThrow(/unfinished/);
    const u = await day();
    await expect(carryTask(db, u.id, D, "2026-11-16")).rejects.toThrow(/later week/);
  });

  it("dropped work is kept as history and is not carried", async () => {
    const t = await day();
    await dropTask(db, t.id, D);
    expect((await listGoals(db)).filter((g) => g.carriedFromId === t.id)).toHaveLength(0);
    expect((await getGoal(db, t.id))!.status).toBe("dropped");
  });
});

describe("activity history", () => {
  it("records real events in order: completed, reopened, carried and dropped", async () => {
    const a = await day({ title: "A" });
    const b = await day({ title: "B" });
    const c = await day({ title: "C" });
    await completeTask(db, a.id, "2026-11-19");
    await reopenTask(db, a.id, "2026-11-19");
    await completeTask(db, a.id, "2026-11-19");
    await carryTask(db, b.id, "2026-11-20", NEXT);
    await dropTask(db, c.id, "2026-11-21");
    const events = await listActivity(db);
    expect(events.map((e) => `${e.kind}:${e.title}`).reverse()).toEqual(["completed:A", "reopened:A", "completed:A", "carried:B", "dropped:C"]);
    expect(events.find((e) => e.kind === "carried")).toMatchObject({ minutes: 90, day: "2026-11-20" });
  });

  it("does not log a change that did not happen", async () => {
    const t = await day();
    await completeTask(db, t.id, D);
    await completeTask(db, t.id, D);
    expect((await listActivity(db)).filter((e) => e.kind === "completed")).toHaveLength(1);
  });

  it("survives deleting the goal, with its title", async () => {
    const t = await day({ title: "Gone" });
    await completeTask(db, t.id, D);
    await db.prepare("DELETE FROM goals WHERE id = ?").bind(t.id).run();
    const e = (await listActivity(db))[0];
    expect(e).toMatchObject({ kind: "completed", title: "Gone", goalId: null });
  });
});
