import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getOrCreateReview, listReviews } from "@/lib/db/coachReviews";
import type { ReviewFacts } from "@/lib/domain/patterns";

const db = (env as unknown as { DB: D1Database }).DB;
const facts: ReviewFacts = { kind: "week", periodStart: "2026-12-07", score: { committed: 7, kept: 3 }, nextLimit: 4, weekScores: [], facts: [] };

beforeEach(async () => { await db.prepare("DELETE FROM coach_reviews").run(); });

describe("coach reviews", () => {
  it("stores a review once and never rewrites it", async () => {
    const first = await getOrCreateReview(db, facts, undefined);
    expect(first).toMatchObject({ kind: "week", periodStart: "2026-12-07", source: "template", headline: "Week of 7 Dec. Kept 3 of 7." });
    const again = await getOrCreateReview(db, { ...facts, score: { committed: 7, kept: 7 } }, undefined);
    expect(again.headline).toBe(first.headline);
    expect(await listReviews(db)).toHaveLength(1);
  });
});

import { latestReviews, storedLatestWeekReview } from "@/lib/db/coachReviews";
import { chooseCommitments, ensureWeek } from "@/lib/db/commitments";
import { createGoal } from "@/lib/db/goals";
import { completeTask } from "@/lib/db/tasks";
import { addDays } from "@/lib/domain/dates";

describe("latestReviews", () => {
  beforeEach(async () => {
    for (const t of ["week_commitments", "week_plans", "goals", "activity_events"]) await db.prepare(`DELETE FROM ${t}`).run();
  });

  async function closedWeek(monday: string, n: number, done: number) {
    const ids: number[] = [];
    for (let i = 0; i < n; i++) ids.push((await createGoal(db, { horizon: "week", title: `t${i}`, startDate: monday, endDate: addDays(monday, 6) })).id);
    await ensureWeek(db, monday);
    await chooseCommitments(db, monday, ids, monday);
    for (const id of ids.slice(0, done)) await completeTask(db, id, monday);
  }

  it("has nothing to say before any week has closed", async () => {
    expect(await latestReviews(db, "2026-12-09", undefined)).toEqual({ week: null, month: null });
  });

  it("says nothing about a closed week with no promises (no data yet)", async () => {
    await ensureWeek(db, "2026-11-30");
    await ensureWeek(db, "2026-12-07"); // closes the empty week
    expect(await latestReviews(db, "2026-12-08", undefined)).toEqual({ week: null, month: null });
  });

  it("reviews the last closed week, and the last month once it has ended", async () => {
    await closedWeek("2026-11-30", 4, 1);
    await ensureWeek(db, "2026-12-07");
    const r = await latestReviews(db, "2026-12-08", undefined);
    expect(r.week).toMatchObject({ kind: "week", periodStart: "2026-11-30", headline: "Week of 30 Nov. Kept 1 of 4." });
    expect(r.month).toMatchObject({ kind: "month", periodStart: "2026-11-01", headline: "November. Kept 1 of 4." });
  });
});

describe("Home reads only stored reviews", () => {
  it("has no stored week review until the review page writes one", async () => {
    for (const t of ["coach_reviews", "week_commitments", "week_plans", "goals"]) await db.prepare(`DELETE FROM ${t}`).run();
    const id = (await createGoal(db, { horizon: "week", title: "t", startDate: "2026-11-30", endDate: "2026-12-06" })).id;
    await ensureWeek(db, "2026-11-30");
    await chooseCommitments(db, "2026-11-30", [id], "2026-11-30");
    await ensureWeek(db, "2026-12-07");
    expect(await storedLatestWeekReview(db)).toBeNull();
    await latestReviews(db, "2026-12-07", undefined);
    expect(await storedLatestWeekReview(db)).toMatchObject({ periodStart: "2026-11-30" });
  });
});
