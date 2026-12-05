import { env } from "cloudflare:workers";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createGoal } from "@/lib/db/goals";
import { carryTask, completeTask, dropTask, skipTask, updateGoalTracked } from "@/lib/db/tasks";
import { createRule, endRule, generateInstances } from "@/lib/db/recurrence";
import { assertUnlocked } from "@/lib/db/locks";
import { chooseCommitments, closeToday, ensureWeek, getWeekPlan, listClosedWeeks, listCommitments, promise } from "@/lib/db/commitments";
import { setWeekStartsOn, weekEnd, weekStart } from "@/lib/domain/dates";

const db = (env as unknown as { DB: D1Database }).DB;

/** A weekly goal for the week holding `date`: the thing a promise points at. */
const weekGoal = (date: string, over: Record<string, unknown> = {}) =>
  createGoal(db, { horizon: "week", title: `goal ${date}`, startDate: weekStart(date), endDate: weekEnd(date), estMinutes: 30, ...over } as never);
const dayTask = (date: string, over: Record<string, unknown> = {}) =>
  createGoal(db, { horizon: "day", title: `task ${date}`, startDate: date, endDate: date, estMinutes: 30, ...over } as never);

/** A finished week: `n` promises made in the week of `monday`, the first `done` of them completed. */
async function pastWeek(monday: string, n: number, done: number) {
  const ids: number[] = [];
  for (let i = 0; i < n; i++) ids.push((await weekGoal(monday)).id);
  await ensureWeek(db, monday);
  await chooseCommitments(db, monday, ids, monday);
  for (const id of ids.slice(0, done)) await completeTask(db, id, monday);
  return ids;
}

beforeEach(async () => {
  await db.prepare("DELETE FROM recurrence_rules").run();
  await db.prepare("DELETE FROM week_commitments").run();
  await db.prepare("DELETE FROM week_plans").run();
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM activity_events").run();
});
afterEach(() => setWeekStartsOn(1));

describe("ensureWeek", () => {
  it("opens the first week with no limit and a provisional pick of every weekly goal", async () => {
    for (let i = 0; i < 9; i++) await weekGoal("2026-12-08");
    await dayTask("2026-12-08"); // a day task is a step, never a promise
    const w = await ensureWeek(db, "2026-12-07");
    expect(w).toMatchObject({ weekStart: "2026-12-07", limit: 0, provisional: true, autoPicked: false, closedAt: null });
    expect(await listCommitments(db, w.weekStart)).toHaveLength(9);
  });

  it("allows any number of promises in a week with no limit", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 12; i++) ids.push((await weekGoal("2026-12-08")).id);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", ids, "2026-12-07");
    expect(await listCommitments(db, "2026-12-07")).toHaveLength(12);
  });

  it("is idempotent when called twice at once", async () => {
    for (let i = 0; i < 3; i++) await weekGoal("2026-12-08");
    await Promise.all([ensureWeek(db, "2026-12-07"), ensureWeek(db, "2026-12-07")]);
    const n = await db.prepare("SELECT COUNT(*) AS c FROM week_plans").first<{ c: number }>();
    expect(n!.c).toBe(1);
    expect(await listCommitments(db, "2026-12-07")).toHaveLength(3);
  });

  it("auto-picks after the day the week was opened", async () => {
    await weekGoal("2026-12-09");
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

  it("keeps the open week when the start day moves later (Sunday to Monday)", async () => {
    setWeekStartsOn(0);
    await ensureWeek(db, "2026-12-08"); // week of Sun 6 Dec
    setWeekStartsOn(1);
    const w = await ensureWeek(db, "2026-12-09");
    expect(w).toMatchObject({ weekStart: "2026-12-06", closedAt: null });
    const n = await db.prepare("SELECT COUNT(*) AS c FROM week_plans").first<{ c: number }>();
    expect(n!.c).toBe(1);
  });

  it("doesn't open a second overlapping week when the start day moves earlier (Monday to Sunday)", async () => {
    await ensureWeek(db, "2026-12-09"); // week of Mon 7 Dec
    setWeekStartsOn(0);
    expect(await ensureWeek(db, "2026-12-10")).toMatchObject({ weekStart: "2026-12-07" });
    const n = await db.prepare("SELECT COUNT(*) AS c FROM week_plans").first<{ c: number }>();
    expect(n!.c).toBe(1);
    expect(weekStart("2026-12-10")).toBe("2026-12-06");
  });
});

describe("choosing and promising", () => {
  it("refuses to choose past the limit with the exact copy", async () => {
    await pastWeek("2026-11-30", 4, 2); // kept 2 of 4 → limit 3
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push((await weekGoal("2026-12-08")).id);
    await ensureWeek(db, "2026-12-07");
    await expect(chooseCommitments(db, "2026-12-07", ids, "2026-12-07")).rejects.toThrow("You've earned 3 this week. Finish them to unlock more.");
  });

  it("replaces the provisional pick with her choice", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 4; i++) ids.push((await weekGoal("2026-12-08")).id);
    await ensureWeek(db, "2026-12-07");
    const w = await chooseCommitments(db, "2026-12-07", ids.slice(0, 2), "2026-12-07");
    expect(w).toMatchObject({ provisional: false, autoPicked: false });
    expect((await listCommitments(db, "2026-12-07")).map((c) => c.goalId).sort()).toEqual(ids.slice(0, 2).sort());
  });

  it("promises one more until the week is full", async () => {
    await pastWeek("2026-11-30", 1, 0); // kept 0 → limit 1
    const a = await weekGoal("2026-12-08");
    const b = await weekGoal("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [], "2026-12-07");
    await promise(db, a.id, "2026-12-07");
    await expect(promise(db, b.id, "2026-12-07")).rejects.toThrow("You've earned 1 this week. Finish them to unlock more.");
  });
});

describe("choosing next week from the review", () => {
  it("creates next week's row on save with the earned limit", async () => {
    const ids: number[] = [];
    for (let i = 0; i < 5; i++) ids.push((await weekGoal("2026-12-09")).id);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", ids, "2026-12-07");
    await completeTask(db, ids[0], "2026-12-09");
    await completeTask(db, ids[1], "2026-12-09");
    const next = [await weekGoal("2026-12-15"), await weekGoal("2026-12-16"), await weekGoal("2026-12-17")].map((t) => t.id);
    const w = await chooseCommitments(db, "2026-12-14", next, "2026-12-13");
    expect(w).toMatchObject({ weekStart: "2026-12-14", limit: 3, provisional: false });
    expect(await ensureWeek(db, "2026-12-14")).toMatchObject({ limit: 3, provisional: false, autoPicked: false });
  });

  it("refuses to choose for a past week that never opened", async () => {
    await expect(chooseCommitments(db, "2026-11-16", [], "2026-12-07")).rejects.toThrow(/not been opened/);
  });
});

describe("closeToday", () => {
  async function gym() {
    const rule = await createRule(db, { title: "Gym", frequency: "daily", weekdays: [], startDate: "2026-12-07", estMinutes: 60 } as never);
    await generateInstances(db, "2026-12-07", "2026-12-13");
    return rule;
  }
  const status = async (id: number) => (await db.prepare("SELECT status FROM goals WHERE id = ?").bind(id).first<{ status: string }>())!.status;

  it("marks today's open routine sessions not done, and leaves other tasks alone", async () => {
    const rule = await gym();
    const step = await dayTask("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    const wed = (await db.prepare("SELECT id FROM goals WHERE recurrence_id = ? AND start_date = '2026-12-09'").bind(rule.id).first<{ id: number }>())!.id;
    expect(await closeToday(db, "2026-12-09")).toEqual({ skipped: 1, weekClosed: false });
    expect(await status(wed)).toBe("skipped");
    expect(await status(step.id)).toBe("planned");
  });

  it("closes the week on its last day and scores the promised goals", async () => {
    const a = await weekGoal("2026-12-08");
    const b = await weekGoal("2026-12-08");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [a.id, b.id], "2026-12-07");
    await completeTask(db, a.id, "2026-12-13");
    expect(await closeToday(db, "2026-12-13")).toEqual({ skipped: 0, weekClosed: true });
    expect(await getWeekPlan(db, "2026-12-07")).toMatchObject({ committed: 2, kept: 1 });
  });
});

describe("locks", () => {
  async function promised(over: Record<string, unknown> = {}) {
    const t = await weekGoal("2026-12-08", over);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [t.id], "2026-12-07");
    return t;
  }

  it("refuses moving, deleting or carrying a committed task, but allows drop", async () => {
    const t = await promised();
    await expect(updateGoalTracked(db, t.id, { endDate: "2026-12-20", startDate: "2026-12-14" }, "2026-12-08")).rejects.toThrow(/promise for this week/);
    await expect(carryTask(db, t.id, "2026-12-08", "2026-12-14")).rejects.toThrow(/promise for this week/);
    await expect(assertUnlocked(db, t.id, "delete")).rejects.toThrow(/promise for this week/);
    expect((await updateGoalTracked(db, t.id, { title: "renamed", endDate: t.endDate }, "2026-12-08")).title).toBe("renamed");
    expect((await dropTask(db, t.id, "2026-12-08")).status).toBe("dropped");
  });

  it("refuses deleting a parent whose child is committed", async () => {
    const parent = await createGoal(db, { horizon: "month", title: "trek prep", startDate: "2026-12-01", endDate: "2026-12-31" });
    await promised({ parentId: parent.id });
    await expect(assertUnlocked(db, parent.id, "delete")).rejects.toThrow(/promise for this week/);
  });

  it("unlocks once the week is closed", async () => {
    const t = await promised();
    await ensureWeek(db, "2026-12-14");
    await expect(assertUnlocked(db, t.id, "delete")).resolves.toBeUndefined();
  });
});

describe("final review fixes", () => {
  async function confirmed(dates: string[]) {
    const ids: number[] = [];
    for (const d of dates) ids.push((await weekGoal(d)).id);
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", ids, "2026-12-07");
    return ids;
  }
  const promisedIds = async () => (await listCommitments(db, "2026-12-07")).map((c) => c.goalId).sort();

  it("saving the picker again keeps promises already kept or missed", async () => {
    const [a, b, c] = await confirmed(["2026-12-08", "2026-12-08", "2026-12-10"]);
    await completeTask(db, a, "2026-12-08");
    await skipTask(db, b, "2026-12-08");
    await chooseCommitments(db, "2026-12-07", [c], "2026-12-09");
    expect(await promisedIds()).toEqual([a, b, c].sort());
  });

  it("once confirmed, choosing again can only add", async () => {
    const [a, b] = await confirmed(["2026-12-09", "2026-12-10"]);
    const extra = (await weekGoal("2026-12-11")).id;
    await chooseCommitments(db, "2026-12-07", [b, extra], "2026-12-08");
    expect(await promisedIds()).toEqual([a, b, extra].sort());
  });

  it("while provisional, open picks can be swapped but a done one stays", async () => {
    const a = (await weekGoal("2026-12-07")).id;
    const b = (await weekGoal("2026-12-08")).id;
    const c = (await weekGoal("2026-12-09")).id;
    await ensureWeek(db, "2026-12-07"); // provisional pick: a, b, c
    await completeTask(db, a, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [c], "2026-12-07");
    expect(await promisedIds()).toEqual([a, c].sort());
  });

  it("only open goals can be promised", async () => {
    const done = await weekGoal("2026-12-08");
    await completeTask(db, done.id, "2026-12-08");
    await ensureWeek(db, "2026-12-07");
    await chooseCommitments(db, "2026-12-07", [], "2026-12-07");
    await expect(promise(db, done.id, "2026-12-08")).rejects.toThrow(/open weekly goal/);
    await expect(chooseCommitments(db, "2026-12-07", [done.id], "2026-12-08")).rejects.toThrow(/open weekly goal/);
  });

  it("a promise ticked after its week ended doesn't count", async () => {
    const [a] = await confirmed(["2026-12-08"]);
    await completeTask(db, a, "2026-12-15");
    await ensureWeek(db, "2026-12-15");
    expect(await getWeekPlan(db, "2026-12-07")).toMatchObject({ committed: 1, kept: 0 });
  });

  it("a tick made inside the week that syncs after the week closed still counts", async () => {
    const [a] = await confirmed(["2026-12-13"]);
    await ensureWeek(db, "2026-12-14"); // closes with kept 0
    await completeTask(db, a, "2026-12-13"); // the queued Sunday tick arrives on Monday
    expect(await getWeekPlan(db, "2026-12-07")).toMatchObject({ committed: 1, kept: 1 });
    const [w] = await listClosedWeeks(db);
    expect(w.items[0].kept).toBe(true);
  });

  it("closing a week raises next week's limit if more was kept after choosing early", async () => {
    const ids = await confirmed(["2026-12-08", "2026-12-08", "2026-12-09", "2026-12-09", "2026-12-12", "2026-12-13", "2026-12-13"]);
    for (const id of ids.slice(0, 4)) await completeTask(db, id, "2026-12-12");
    const n = (await weekGoal("2026-12-15")).id;
    expect((await chooseCommitments(db, "2026-12-14", [n], "2026-12-12")).limit).toBe(5);
    for (const id of ids.slice(4)) await completeTask(db, id, "2026-12-13");
    expect((await ensureWeek(db, "2026-12-14")).limit).toBe(8);
  });

  it("a routine session or a day task can't be promised", async () => {
    const rule = await createRule(db, { title: "Trek walk", frequency: "daily", weekdays: [], startDate: "2026-12-07", estMinutes: 30 } as never);
    await generateInstances(db, "2026-12-07", "2026-12-13");
    const fri = await db.prepare("SELECT id FROM goals WHERE recurrence_id = ? AND start_date = '2026-12-11'").bind(rule.id).first<{ id: number }>();
    const step = await dayTask("2026-12-09");
    await ensureWeek(db, "2026-12-07");
    expect(await listCommitments(db, "2026-12-07")).toHaveLength(0);
    await expect(chooseCommitments(db, "2026-12-07", [fri!.id], "2026-12-07")).rejects.toThrow(/open weekly goal/);
    await expect(promise(db, step.id, "2026-12-07")).rejects.toThrow(/weekly goal/);
    await endRule(db, rule.id, "2026-12-08");
  });
});
