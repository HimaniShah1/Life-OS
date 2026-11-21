import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal, updateGoal } from "@/lib/db/goals";
import { awardIfCompleted, getXpSummary } from "@/lib/db/xp";

const db = (env as unknown as { DB: D1Database }).DB;
const D = "2026-11-21";

const make = (horizon: "day" | "week" | "month", estHours = 1) =>
  createGoal(db, { horizon, title: horizon, startDate: "2026-11-16", endDate: "2026-11-22", estHours });

const complete = async (id: number, day = D) => {
  const g = await updateGoal(db, id, { current: 1 });
  return awardIfCompleted(db, g, day);
};

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
});

describe("xp events", () => {
  it("xp is awarded for day and week goals only", async () => {
    expect(await complete((await make("day")).id)).toBe(20);
    expect(await complete((await make("week", 2)).id)).toBe(30);
    expect(await complete((await make("month")).id)).toBe(0);
    expect((await getXpSummary(db, D)).totalXp).toBe(50);
  });

  it("completing a goal twice awards once", async () => {
    const g = await make("day");
    expect(await complete(g.id)).toBe(20);
    expect(await complete(g.id)).toBe(0);
    expect((await getXpSummary(db, D)).totalXp).toBe(20);
  });

  it("unticking removes its XP event, and ticking again re-awards", async () => {
    const g = await make("day");
    await complete(g.id);
    const un = await updateGoal(db, g.id, { current: 0 });
    await awardIfCompleted(db, un, D);
    expect((await getXpSummary(db, D)).totalXp).toBe(0);
    expect(await complete(g.id)).toBe(20);
  });

  it("deleting a goal removes its XP, and the summary reports streak and level", async () => {
    const a = await make("day", 0);
    const b = await make("day", 0);
    await complete(a.id, "2026-11-20");
    await complete(b.id, "2026-11-21");
    const s = await getXpSummary(db, D);
    expect(s.streak).toBe(2);
    expect(s.level).toBe(1);
    expect(s.history.map((h) => h.day)).toEqual(["2026-11-21", "2026-11-20"]);
    await db.prepare("DELETE FROM goals WHERE id = ?").bind(b.id).run();
    expect((await getXpSummary(db, D)).totalXp).toBe(10);
  });
});
