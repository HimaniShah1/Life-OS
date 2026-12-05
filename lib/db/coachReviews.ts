import type { D1Database } from "@cloudflare/workers-types";
import { writeReview } from "@/lib/coach/review";
import type { ReviewFacts } from "@/lib/domain/patterns";

export interface CoachReview {
  kind: "week" | "month";
  periodStart: string;
  headline: string;
  body: string;
  order: string;
  source: "ai" | "template";
  createdAt: string;
}

interface Row { kind: "week" | "month"; period_start: string; headline: string; body: string; order_text: string; source: "ai" | "template"; created_at: string }
const toReview = (r: Row): CoachReview => ({ kind: r.kind, periodStart: r.period_start, headline: r.headline, body: r.body, order: r.order_text, source: r.source, createdAt: r.created_at });

export async function getReviewFor(db: D1Database, kind: "week" | "month", periodStart: string): Promise<CoachReview | null> {
  const r = await db.prepare("SELECT * FROM coach_reviews WHERE kind = ? AND period_start = ?").bind(kind, periodStart).first<Row>();
  return r ? toReview(r) : null;
}

/** The stored review for a period, or a new one written now. Written once: later calls never rewrite it. */
export async function getOrCreateReview(db: D1Database, f: ReviewFacts, apiKey: string | undefined): Promise<CoachReview> {
  const had = await getReviewFor(db, f.kind, f.periodStart);
  if (had) return had;
  const w = await writeReview(f, apiKey);
  await db
    .prepare("INSERT OR IGNORE INTO coach_reviews (kind, period_start, facts, headline, body, order_text, source) VALUES (?,?,?,?,?,?,?)")
    .bind(f.kind, f.periodStart, JSON.stringify(f), w.headline, w.body, w.order, w.source)
    .run();
  return (await getReviewFor(db, f.kind, f.periodStart))!;
}

/** Every stored review, newest period first. */
export async function listReviews(db: D1Database): Promise<CoachReview[]> {
  const { results } = await db.prepare("SELECT * FROM coach_reviews ORDER BY period_start DESC, kind").all<Row>();
  return results.map(toReview);
}
