import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGoal } from "@/lib/db/goals";
import { carryTask, completeTask, dropTask, updateGoalTracked } from "@/lib/db/tasks";
import { assertUnlocked } from "@/lib/db/locks";
import { chooseCommitments, closeToday, ensureWeek, getWeekPlan, listClosedWeeks, listCommitments, promise } from "@/lib/db/commitments";
import { setWeekStartsOn, weekStart } from "@/lib/domain/dates";

const db = (env as unknown as { DB: D1Database }).DB;

const dayTask = (date: string, over: Record<string, unknown> = {}) =>
  createGoal(db, { horizon: "day", title: `task ${date}`, startDate: date, endDate: date, estMinutes: 30, ...over } as never);

/** A finished week: `n` promises made in the week of `monday`, the first `done` of them completed. */
async function pastWeek(monday: string, n: number, done: number) {
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push((await dayTask(monday)).id);
  await ensureWeek(db, monday);
  await chooseCommitments(db, monday, ids, monday);
  for (const id of ids.slice(0, done)) await completeTask(db, id, monday);
  return ids;
}

beforeEach(async () => {
  await db.prepare("DELETE FROM week_commitments").run();
  await db.prepare("DELETE FROM week_plans").run();
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM activity_events").run();
});
afterEach(() => setWeekStartsOn(1));

describe("ensureWeek", () => {
  it("opens the first week at 7 with a provisional pick", async () => {
    for (let i = 0; i < 9; i++) await dayTask("2026-12-08");
    const w = await ensureWeek(db, "2026-12-07");
    expect(w).toMatchObject({ weekStart: "2026-12-07", limit: 7, provisional: true, autoPicked: false, closedAt: null });
    expect(await listCommitments(db, w.weekStart)).toHaveLength(7);
  });

  it("is idempotent when called twice at once", async () => {
    for (let i = 0; i < 3; i++) await dayTask("2026-12-08");
    await Promise.all([ensureWeek(db, "2026-12-07"), ensureWeek(db, "2026-12-07")]);
    const n = await db.prepare("SELECT COUNT(*) AS c FROM week_plans").first<{ c: number }>();
    expect(n!.c).toBe(1);
    expect(await listCommitments(db, "2026-12-07")).toHaveLength(3);
  });

  it("auto-picks after the day the week was opened", async () => {
    await dayTask("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    expect(await ensureWeek(db, "2026-12-07")).toMatchObject({ provisional: true });
    expect(await ensureWeek(db, "2026-12-08")).toMatchObject({ provisional: false, autoPicked: true });
  });

  it("closes last week and earns kept + 1", async () => {
    await pastWeek("2026-11-30", 5, 2);
    expect((await ensureWeek(db, "2026-12-07")).limit).toBe(3);
    expect(await getWeekPlan(db, "2026-11-30")).toMatchObject({ committed: 5, kept: 2 });
    expect((await getWeekPlan(db, "2026-11-30"))!.closedAt).not.toBeNull();
  });

  it("skips gap weeks when computing the limit", async () => {
    await pastWeek("2026-11-16", 4, 4);
    expect((await ensureWeek(db, "2026-12-07")).limit).toBe(5);
    expect(await getWeekPlan(db, "2026-11-23")).toBeNull();
  });

  it("keeps per-promise results after the week closes", async () => {
    await pastWeek("2026-11-30", 2, 1);
    await ensureWeek(db, "2026-12-07");
    const [w] = await listClosedWeeks(db);
    expect(w.weekStart).toBe("2026-11-30");
    expect(w.items.map((i) => i.kept).sort()).toEqual([false, true]);
  });

  it("opens under a new key after the week-start setting changes", async () => {
    await ensureWeek(db, "2026-12-09");
    setWeekStartsOn(0);
    await expect(ensureWeek(db, "2026-12-10")).resolves.toMatchObject({ weekStart: weekStart("2026-12-10") });
  });
});

describe("choosing and promising", () => {
  it("refuses to choose past the limit with the exact copy", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 8; i++) ids.push((await dayTask("2026-12-08")).id);
    await ensureWeek(db, "2026-12-07");
    await expect(chooseCommitments(db, "2026-12-07", ids, "2026-12-07")).rejects.toThrow("You've earned 7 this week. Finish them to unlock more.");
  });

  it("replaces the provisional pick with her choice", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push((await dayTask("2026-12-08")).id);
    await ensureWeek(db, "2026-12-07");
    const w = await chooseCommitments(db, "2026-12-07", ids.slice(0, 2), "2026-12-07");
    expect(w).toMatchObject({ provisional: false, autoPicked: false });
    expect((await listCommitments(db, "2026-12-07")).map((c) => c.goalId).sort()).toEqual(ids.slice(0, 2).sort());
  });

  it("promises one more until the week is full", async () => {
    await pastWeek("2026-11-30", 1, 0); // kept 0 → limit 1
    const a = await dayTask("2026-12-08");
    const b = await dayTask("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [], "2026-12-07");
    await promise(db, a.id, "2026-12-07");
    await expect(promise(db, b.id, "2026-12-07")).rejects.toThrow("You've earned 1 this week. Finish them to unlock more.");
  });
});

describe("choosing next week from the review", () => {
  it("creates next week's row on save with the earned limit", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) ids.push((await dayTask("2026-12-09")).id);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", ids, "2026-12-07");
    await completeTask(db, ids[0], "2026-12-09");
    await completeTask(db, ids[1], "2026-12-09");
    const next = [await dayTask("2026-12-15"), await dayTask("2026-12-16"), await dayTask("2026-12-17")].map((t) => t.id);
    const w = await chooseCommitments(db, "2026-12-14", next, "2026-12-13");
    expect(w).toMatchObject({ weekStart: "2026-12-14", limit: 3, provisional: false });
    expect(await ensureWeek(db, "2026-12-14")).toMatchObject({ limit: 3, provisional: false, autoPicked: false });
  });

  it("refuses to choose for a past week that never opened", async () => {
    await expect(chooseCommitments(db, "2026-11-16", [], "2026-12-07")).rejects.toThrow(/not been opened/);
  });
});

describe("closeToday", () => {
  it("skips open promises due today and closes the week on its last day", async () => {
    const a = await dayTask("2026-12-13");
    const b = await dayTask("2026-12-13");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [a.id, b.id], "2026-12-07");
    await completeTask(db, a.id, "2026-12-13");
    expect(await closeToday(db, "2026-12-13")).toEqual({ skipped: 1, weekClosed: true });
    expect(await getWeekPlan(db, "2026-12-07")).toMatchObject({ committed: 2, kept: 1 });
  });

  it("does not close the week before its last day", async () => {
    const a = await dayTask("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [a.id], "2026-12-07");
    expect(await closeToday(db, "2026-12-09")).toEqual({ skipped: 1, weekClosed: false });
  });
});

describe("locks", () => {
  async function promised(over: Record<string, unknown> = {}) {
    const t = await dayTask("2026-12-08", over);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [t.id], "2026-12-07");
    return t;
  }

  it("refuses moving, deleting or carrying a committed task, but allows drop", async () => {
    const t = await promised();
    await expect(updateGoalTracked(db, t.id, { endDate: "2026-12-10", startDate: "2026-12-10" }, "2026-12-08")).rejects.toThrow(/promise for this week/);
    await expect(carryTask(db, t.id, "2026-12-08", "2026-12-14")).rejects.toThrow(/promise for this week/);
    await expect(assertUnlocked(db, t.id, "delete")).rejects.toThrow(/promise for this week/);
    expect((await updateGoalTracked(db, t.id, { title: "renamed", endDate: t.endDate }, "2026-12-08")).title).toBe("renamed");
    expect((await dropTask(db, t.id, "2026-12-08")).status).toBe("dropped");
  });

  it("refuses deleting a parent whose child is committed", async () => {
    const parent = await createGoal(db, { horizon: "week", title: "trek prep", startDate: "2026-12-07", endDate: "2026-12-13" });
    await promised({ parentId: parent.id });
    await expect(assertUnlocked(db, parent.id, "delete")).rejects.toThrow(/promise for this week/);
  });

  it("unlocks once the week is closed", async () => {
    const t = await promised();
    await ensureWeek(db, "2026-12-14");
    await expect(assertUnlocked(db, t.id, "delete")).resolves.toBeUndefined();
  });
});
