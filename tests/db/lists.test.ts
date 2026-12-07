import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal, deleteGoal, getGoal, listGoals, ValidationError } from "@/lib/db/goals";
import { ensureListWeeks, listFor, removeList, saveList, setSolved } from "@/lib/db/lists";

const db = (env as unknown as { DB: D1Database }).DB;
const TEXT = "Sliding Window: 3, 76, 209\nTwo Pointers: 11, 15";

async function setup() {
  const job = await createGoal(db, { horizon: "year", title: "Job", startDate: "2026-12-07", endDate: "2027-03-31" });
  const week = await createGoal(db, { horizon: "week", title: "DSA", parentId: job.id, startDate: "2026-12-07", endDate: "2026-12-13", target: 3, unit: "problems" });
  return { job, week };
}
const weekGoals = async () => (await listGoals(db)).filter((g) => g.horizon === "week").sort((a, b) => a.startDate.localeCompare(b.startDate));

beforeEach(async () => {
  await db.prepare("DELETE FROM study_lists").run();
  await db.prepare("DELETE FROM goals").run();
});

describe("problem lists", () => {
  it("attaches to the weekly goal it was pasted on and takes its number as the weekly amount", async () => {
    const { job, week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    const list = (await listFor(db, week.id))!;
    expect(list.perWeek).toBe(3);
    expect(list.items.map((i) => i.number)).toEqual([3, 76, 209, 11, 15]);
    expect((await listFor(db, job.id))!.id).toBe(list.id);
    await ensureListWeeks(db, "2026-12-08");
    expect(await weekGoals()).toHaveLength(1);
  });
  it("refuses text with no problems in it, and day tasks", async () => {
    const { week } = await setup();
    await expect(saveList(db, { goalId: week.id, text: "just do it" }, "2026-12-07")).rejects.toThrow(ValidationError);
    const day = await createGoal(db, { horizon: "day", title: "x", startDate: "2026-12-07", endDate: "2026-12-07" });
    await expect(saveList(db, { goalId: day.id, text: TEXT }, "2026-12-07")).rejects.toThrow(ValidationError);
  });
  it("moves the weekly goal as problems are solved and unsolved", async () => {
    const { week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    const { id } = (await listFor(db, week.id))!;
    for (const n of [3, 76, 209]) await setSolved(db, id, n, true, "2026-12-07");
    expect(await getGoal(db, week.id)).toMatchObject({ current: 3, status: "completed" });
    await setSolved(db, id, 209, false, "2026-12-07");
    expect(await getGoal(db, week.id)).toMatchObject({ current: 2, status: "in_progress" });
  });
  it("makes next week's goal by itself, for no more than is left", async () => {
    const { job, week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    const { id } = (await listFor(db, week.id))!;
    for (const n of [3, 76, 209]) await setSolved(db, id, n, true, "2026-12-08");
    await ensureListWeeks(db, "2026-12-14");
    await ensureListWeeks(db, "2026-12-15");
    const weeks = await weekGoals();
    expect(weeks).toHaveLength(2);
    expect(weeks[1]).toMatchObject({ title: "DSA", parentId: job.id, startDate: "2026-12-14", endDate: "2026-12-20", target: 2, unit: "problems" });
  });
  it("makes next week's goal on the last two days, so it can be promised ahead", async () => {
    const { week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    await ensureListWeeks(db, "2026-12-12");
    expect(await weekGoals()).toHaveLength(2);
  });
  it("does not bring back a week's goal she deleted", async () => {
    const { week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    await deleteGoal(db, week.id);
    await ensureListWeeks(db, "2026-12-08");
    expect(await weekGoals()).toHaveLength(0);
  });
  it("keeps what is solved when the list is pasted again, and can be removed", async () => {
    const { week } = await setup();
    await saveList(db, { goalId: week.id, text: TEXT }, "2026-12-07");
    const { id } = (await listFor(db, week.id))!;
    await setSolved(db, id, 3, true, "2026-12-07");
    await saveList(db, { goalId: week.id, text: "Trie: 208, 3" }, "2026-12-07");
    expect((await listFor(db, week.id))!.items.map((i) => [i.number, i.doneOn])).toEqual([[208, null], [3, "2026-12-07"]]);
    await removeList(db, id);
    expect(await listFor(db, week.id)).toBeNull();
    expect(await db.prepare("SELECT COUNT(*) AS n FROM study_items").first("n")).toBe(0);
  });
});
