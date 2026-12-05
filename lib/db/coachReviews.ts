import type { D1Database } from "@cloudflare/workers-types";
import { writeReview } from "@/lib/coach/review";
import { addDays, monthRange } from "@/lib/domain/dates";
import { monthFacts, weekFacts, type ReviewFacts, type WeekRecord } from "@/lib/domain/patterns";
import { listClosedWeeks, upcomingLimit } from "./commitments";
import { listGoals } from "./goals";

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

/** The newest stored week review, without writing one. Home uses this so it never waits on the coach. */
export async function storedLatestWeekReview(db: D1Database): Promise<CoachReview | null> {
  const r = await db.prepare("SELECT * FROM coach_reviews WHERE kind = 'week' ORDER BY period_start DESC LIMIT 1").first<Row>();
  return r ? toReview(r) : null;
}

/** Every stored review, newest period first. */
export async function listReviews(db: D1Database): Promise<CoachReview[]> {
  const { results } = await db.prepare("SELECT * FROM coach_reviews ORDER BY period_start DESC, kind").all<Row>();
  return results.map(toReview);
}

/** What the detectors need, read once. Weeks are newest first. */
async function patternInput(db: D1Database, today: string) {
  const [goals, closed, last] = await Promise.all([
    listGoals(db),
    listClosedWeeks(db),
    db.prepare("SELECT MAX(day) AS day FROM activity_events").first<{ day: string | null }>(),
  ]);
  const weeks: WeekRecord[] = closed.map((w) => ({
    weekStart: w.weekStart, limit: w.limit, committed: w.committed, kept: w.kept,
    items: w.items.map((i) => ({ goalId: i.goalId, title: i.title, recurrenceId: i.recurrenceId, kept: i.kept })),
  }));
  return { goals, weeks, today, lastCheckIn: last?.day ?? null };
}

/**
 * The review for the last closed week and for the last finished month, writing either the first time it's
 * needed. Facts are only computed when a review doesn't exist yet, so a normal page load is one or two reads.
 */
/** Weeks with no promises are skipped: with no data there is nothing honest to say. */
export async function latestReviews(db: D1Database, today: string, apiKey: string | undefined): Promise<{ week: CoachReview | null; month: CoachReview | null }> {
  const lastWeek = await db.prepare("SELECT week_start FROM week_plans WHERE closed_at IS NOT NULL AND committed > 0 ORDER BY week_start DESC LIMIT 1").first<{ week_start: string }>();
  if (!lastWeek) return { week: null, month: null };
  const { start: monthStart } = monthRange(addDays(monthRange(today).start, -1));
  const { end: monthEnd } = monthRange(monthStart);
  const monthHasWeeks = await db
    .prepare("SELECT 1 AS x FROM week_plans WHERE closed_at IS NOT NULL AND committed > 0 AND week_start >= ? AND week_start <= ? LIMIT 1")
    .bind(monthStart, monthEnd)
    .first();

  let week = await getReviewFor(db, "week", lastWeek.week_start);
  let month = monthHasWeeks ? await getReviewFor(db, "month", monthStart) : null;
  if (!week || (monthHasWeeks && !month)) {
    const input = await patternInput(db, today);
    if (!week) week = await getOrCreateReview(db, weekFacts({ ...input, weekStart: lastWeek.week_start, nextLimit: await upcomingLimit(db, addDays(lastWeek.week_start, 7)) }), apiKey);
    if (monthHasWeeks && !month) month = await getOrCreateReview(db, monthFacts({ ...input, monthStart }), apiKey);
  }
  return { week, month };
}
