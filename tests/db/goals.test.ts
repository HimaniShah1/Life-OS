import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal, deleteGoal, listGoals, moveGoal, updateGoal, ValidationError } from "@/lib/db/goals";
import { weekStart } from "@/lib/domain/dates";
import { DEFAULT_MANTRA, MANTRA_MAX } from "@/lib/domain/mantra";
import { DEFAULT_QUOTES } from "@/lib/domain/quotes";
import { getSettings, setSetting } from "@/lib/db/settings";
import { getReview, saveReview } from "@/lib/db/reviews";

const db = (env as unknown as { DB: D1Database }).DB;

const base = {
  horizon: "week" as const,
  title: "Ship it",
  startDate: "2026-11-16",
  endDate: "2026-11-22",
};

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
});

describe("createGoal validation", () => {
  it("rejects end before start", async () => {
    await expect(createGoal(db, { ...base, startDate: "2026-11-20", endDate: "2026-11-19" })).rejects.toThrow(ValidationError);
    expect(await listGoals(db)).toHaveLength(0);
  });

  it("rejects target of 0 or less", async () => {
    await expect(createGoal(db, { ...base, target: 0 })).rejects.toThrow(ValidationError);
    await expect(createGoal(db, { ...base, target: -2 })).rejects.toThrow(ValidationError);
    expect(await listGoals(db)).toHaveLength(0);
  });

  it("rejects an empty title, a bad horizon and a malformed date", async () => {
    await expect(createGoal(db, { ...base, title: "  " })).rejects.toThrow(ValidationError);
    await expect(createGoal(db, { ...base, horizon: "decade" as never })).rejects.toThrow(ValidationError);
    await expect(createGoal(db, { ...base, startDate: "21/11/2026" })).rejects.toThrow(ValidationError);
    await expect(createGoal(db, { ...base, startDate: "2026-02-31" })).rejects.toThrow(ValidationError);
  });

  it("defaults target to 1 and returns camelCase", async () => {
    const g = await createGoal(db, base);
    expect(g).toMatchObject({ target: 1, current: 0, lifeAreaId: null, status: "planned", description: "", estMinutes: 0, actualMinutes: 0, imageId: null, parentId: null, horizon: "week" });
    expect(g.sortOrder).toBeGreaterThan(0);
    expect(g.updatedAt).toBeTruthy();
  });

  it("applying the same client op id twice creates one goal", async () => {
    const a = await createGoal(db, { ...base, clientOpId: "op-1" });
    const b = await createGoal(db, { ...base, clientOpId: "op-1" });
    expect(b.id).toBe(a.id);
    expect(await listGoals(db)).toHaveLength(1);
  });
});

describe("parent and child dates", () => {
  it("clamps a child's dates into its parent's range", async () => {
    const parent = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const child = await createGoal(db, { ...base, parentId: parent.id, startDate: "2026-10-20", endDate: "2026-12-05" });
    expect(child.startDate).toBe("2026-11-01");
    expect(child.endDate).toBe("2026-11-30");
  });

  it("clamps a child that lies wholly outside to the nearest edge, never end before start", async () => {
    const parent = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const child = await createGoal(db, { ...base, parentId: parent.id, startDate: "2026-12-10", endDate: "2026-12-12" });
    expect(child.startDate <= child.endDate).toBe(true);
    expect(child.startDate >= "2026-11-01" && child.endDate <= "2026-11-30").toBe(true);
  });

  it("rejects a parent that does not exist", async () => {
    await expect(createGoal(db, { ...base, parentId: 99999 })).rejects.toThrow(ValidationError);
  });

  it("re-clamps children when a parent's range shrinks", async () => {
    const parent = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const child = await createGoal(db, { ...base, parentId: parent.id, startDate: "2026-11-05", endDate: "2026-11-28" });
    await updateGoal(db, parent.id, { endDate: "2026-11-15" });
    const after = (await listGoals(db)).find((g) => g.id === child.id)!;
    expect(after.endDate).toBe("2026-11-15");
  });

  it("deleting a parent deletes children", async () => {
    const parent = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const child = await createGoal(db, { ...base, parentId: parent.id });
    await createGoal(db, { ...base, parentId: child.id, horizon: "day", startDate: "2026-11-17", endDate: "2026-11-17" });
    await deleteGoal(db, parent.id);
    expect(await listGoals(db)).toHaveLength(0);
  });
});

describe("updateGoal", () => {
  it("sets completed_at and status when current reaches target, and clears them when it drops", async () => {
    const g = await createGoal(db, { ...base, target: 5 });
    expect(g.completedAt).toBeNull();
    const done = await updateGoal(db, g.id, { current: 5 });
    expect(done.completedAt).not.toBeNull();
    expect(done.status).toBe("completed");
    const undone = await updateGoal(db, g.id, { current: 3 });
    expect(undone.completedAt).toBeNull();
    expect(undone.status).toBe("in_progress");
  });

  it("keeps the original completed_at when updated again while still complete", async () => {
    const g = await createGoal(db, { ...base, target: 1 });
    const first = await updateGoal(db, g.id, { current: 1 });
    await db.prepare("UPDATE goals SET completed_at = '2026-01-01 00:00:00' WHERE id = ?").bind(g.id).run();
    const second = await updateGoal(db, g.id, { current: 1, title: "renamed" });
    expect(first.completedAt).not.toBeNull();
    expect(second.completedAt).toBe("2026-01-01 00:00:00");
  });

  it("validates the merged goal", async () => {
    const g = await createGoal(db, base);
    await expect(updateGoal(db, g.id, { endDate: "2026-11-01" })).rejects.toThrow(ValidationError);
    await expect(updateGoal(db, g.id, { target: 0 })).rejects.toThrow(ValidationError);
    await expect(updateGoal(db, g.id, { parentId: g.id })).rejects.toThrow(ValidationError);
  });

  it("throws NotFound for a missing goal and ignores unknown fields", async () => {
    await expect(updateGoal(db, 424242, { title: "x" })).rejects.toThrow(/not found/i);
    const g = await createGoal(db, base);
    const out = await updateGoal(db, g.id, { title: "ok", id: 7 } as never);
    expect(out.id).toBe(g.id);
  });
});

describe("settings and reviews", () => {
  it("returns defaults from the migration", async () => {
    const s = await getSettings(db);
    expect(s.gamification).toBe(true);
    expect(s.weeklyCapacityHours).toBe(10);
    expect(s.dailyCapacityHours).toBeCloseTo(10 / 7, 1);
  });

  it("sets known keys and rejects unknown keys and bad values", async () => {
    await setSetting(db, "gamification", "off");
    expect((await getSettings(db)).gamification).toBe(false);
    await setSetting(db, "gamification", "on");
    await expect(setSetting(db, "nope", "1")).rejects.toThrow(ValidationError);
    await expect(setSetting(db, "weekly_capacity_hours", "abc")).rejects.toThrow(ValidationError);
    await expect(setSetting(db, "weekly_capacity_hours", "-1")).rejects.toThrow(ValidationError);
  });

  it("saves and reads a review, overwriting the same week", async () => {
    expect(await getReview(db, "2026-11-16")).toBeNull();
    await saveReview(db, "2026-11-16", { wins: "a", blockers: "b", nextFocus: "c" });
    await saveReview(db, "2026-11-16", { wins: "a2", blockers: "b", nextFocus: "c" });
    expect(await getReview(db, "2026-11-16")).toMatchObject({ weekStart: "2026-11-16", wins: "a2" });
  });
});

describe("hierarchy rules", () => {
  it("a child must sit below its parent's level, and levels may be skipped", async () => {
    const year = await createGoal(db, { ...base, horizon: "year", startDate: "2026-01-01", endDate: "2026-12-31" });
    await expect(createGoal(db, { ...base, horizon: "year", parentId: year.id })).rejects.toThrow(/cannot sit under/);
    const day = await createGoal(db, { ...base, horizon: "day", parentId: year.id, startDate: "2026-11-17", endDate: "2026-11-17" });
    expect(day.parentId).toBe(year.id);
  });

  it("moveGoal reparents a goal and refuses a loop", async () => {
    const a = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const b = await createGoal(db, { ...base, horizon: "month", startDate: "2026-11-01", endDate: "2026-11-30" });
    const w = await createGoal(db, { ...base, parentId: a.id });
    const moved = await moveGoal(db, w.id, { parentId: b.id });
    expect(moved.parentId).toBe(b.id);
    await expect(moveGoal(db, a.id, { parentId: w.id })).rejects.toThrow(ValidationError);
  });

  it("rejects an unknown life area or image", async () => {
    await expect(createGoal(db, { ...base, lifeAreaId: 99999 })).rejects.toThrow(/life area/);
    await expect(createGoal(db, { ...base, imageId: 99999 })).rejects.toThrow(/image/);
  });

  it("estimated time is whole minutes", async () => {
    await expect(createGoal(db, { ...base, estMinutes: 12.5 })).rejects.toThrow(ValidationError);
    expect((await createGoal(db, { ...base, estMinutes: 45 })).estMinutes).toBe(45);
  });

  it("new goals are ordered by sortOrder", async () => {
    const a = await createGoal(db, base);
    const b = await createGoal(db, base);
    expect(b.sortOrder).toBeGreaterThan(a.sortOrder);
  });
});

describe("settings", () => {
  it("stores week start, timezone and the separate streak and XP switches", async () => {
    await setSetting(db, "week_start_day", "0");
    await setSetting(db, "timezone", "Asia/Kolkata");
    await setSetting(db, "streak_enabled", "off");
    await setSetting(db, "xp_enabled", "off");
    const s = await getSettings(db);
    expect(s).toMatchObject({ weekStartDay: 0, timezone: "Asia/Kolkata", streakEnabled: false, xpEnabled: false });
    expect(weekStart("2026-11-18")).toBe("2026-11-15"); // a Sunday start
    await setSetting(db, "week_start_day", "1");
    await setSetting(db, "timezone", "");
    await setSetting(db, "streak_enabled", "on");
    await setSetting(db, "xp_enabled", "on");
    await getSettings(db); // reading settings applies the week start
    expect(weekStart("2026-11-18")).toBe("2026-11-16");
  });
  it("rejects a bad week day or timezone", async () => {
    await expect(setSetting(db, "week_start_day", "9")).rejects.toThrow(ValidationError);
    await expect(setSetting(db, "timezone", "Mars/Base")).rejects.toThrow(ValidationError);
  });
  it("capacity comes back in hours and minutes", async () => {
    await setSetting(db, "weekly_capacity_hours", "12");
    const s = await getSettings(db);
    expect(s.weeklyCapacityMinutes).toBe(720);
    await setSetting(db, "weekly_capacity_hours", "10");
  });
});

describe("mantra", () => {
  it("defaults, saves, trims and restores the default when saved empty", async () => {
    await setSetting(db, "mantra", "");
    expect((await getSettings(db)).mantra).toBe(DEFAULT_MANTRA);
    await setSetting(db, "mantra", "  Build the life   I want.  ");
    expect((await getSettings(db)).mantra).toBe("Build the life I want.");
    await setSetting(db, "mantra", "   ");
    expect((await getSettings(db)).mantra).toBe(DEFAULT_MANTRA);
  });
  it("rejects one that is too long", async () => {
    await expect(setSetting(db, "mantra", "x".repeat(MANTRA_MAX + 1))).rejects.toThrow(ValidationError);
  });
});

describe("quotes", () => {
  it("defaults, saves clean lines and restores the defaults when saved empty", async () => {
    await setSetting(db, "quotes", "");
    expect((await getSettings(db)).quotes).toEqual(DEFAULT_QUOTES);
    await setSetting(db, "quotes", "  Go.  \n\n Now   please. ");
    expect((await getSettings(db)).quotes).toEqual(["Go.", "Now please."]);
    await setSetting(db, "quotes", "  \n ");
    expect((await getSettings(db)).quotes).toEqual(DEFAULT_QUOTES);
  });
  it("rejects a quote that is too long", async () => {
    await expect(setSetting(db, "quotes", "x".repeat(201))).rejects.toThrow(ValidationError);
  });
});
