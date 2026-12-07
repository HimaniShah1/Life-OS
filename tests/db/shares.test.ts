import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal, deleteGoal, updateGoal } from "@/lib/db/goals";
import { dayStarts } from "@/lib/db/shares";

const db = (env as unknown as { DB: D1Database }).DB;
const dsa = { horizon: "week" as const, title: "DSA", startDate: "2026-12-07", endDate: "2026-12-13", target: 20 };

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
});

describe("dayStarts", () => {
  it("remembers the count a day started with, whatever happens later that day", async () => {
    const g = await createGoal(db, dsa);
    expect((await dayStarts(db, [g], "2026-12-07")).get(g.id)).toBe(0);
    const after = await updateGoal(db, g.id, { current: 3 });
    expect((await dayStarts(db, [after], "2026-12-07")).get(g.id)).toBe(0);
    expect((await dayStarts(db, [after], "2026-12-08")).get(g.id)).toBe(3);
  });
  it("goes away with its goal", async () => {
    const g = await createGoal(db, dsa);
    await dayStarts(db, [g], "2026-12-07");
    await deleteGoal(db, g.id);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM day_starts").first("n")).toBe(0);
  });
});
