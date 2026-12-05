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
