import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal } from "@/lib/db/goals";
import { completeTask, reopenTask } from "@/lib/db/tasks";
import { getXpSummary } from "@/lib/db/xp";

const db = (env as unknown as { DB: D1Database }).DB;
const D = "2026-11-21";

const make = (horizon: "day" | "week" | "month", estMinutes = 60) =>
  createGoal(db, { horizon, title: horizon, startDate: "2026-11-16", endDate: "2026-11-22", estMinutes });

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM activity_events").run();
});

const total = async () => (await getXpSummary(db, D)).totalXp;

describe("xp events", () => {
  it("xp is awarded for day and week goals only", async () => {
    await completeTask(db, (await make("day")).id, D);
    await completeTask(db, (await make("week", 120)).id, D);
    await completeTask(db, (await make("month")).id, D);
    expect(await total()).toBe(50);
  });

  it("completing a goal twice awards once", async () => {
    const g = await make("day");
    await completeTask(db, g.id, D);
    await completeTask(db, g.id, D);
    expect(await total()).toBe(20);
  });

  it("reopening removes its XP event, and completing again re-awards", async () => {
    const g = await make("day");
    await completeTask(db, g.id, D);
    await reopenTask(db, g.id, D);
    expect(await total()).toBe(0);
    await completeTask(db, g.id, D);
    expect(await total()).toBe(20);
  });

  it("the summary reports streak, level and the days that earned XP", async () => {
    const a = await make("day", 0);
    const b = await make("day", 0);
    await completeTask(db, a.id, "2026-11-20");
    await completeTask(db, b.id, "2026-11-21");
    const s = await getXpSummary(db, D);
    expect(s.streak).toBe(2);
    expect(s.level).toBe(1);
    expect(s.history.map((h) => h.day)).toEqual(["2026-11-21", "2026-11-20"]);
  });

  it("hiding rewards is a setting only: the XP events and history stay", async () => {
    const g = await make("day");
    await completeTask(db, g.id, D);
    await db.prepare("INSERT INTO settings (key, value) VALUES ('gamification','off') ON CONFLICT(key) DO UPDATE SET value='off'").run();
    expect(await total()).toBe(20);
    await db.prepare("UPDATE settings SET value='on' WHERE key='gamification'").run();
  });
});
