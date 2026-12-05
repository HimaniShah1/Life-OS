import type { D1Database } from "@cloudflare/workers-types";
import { hasRoom, nextLimit, refusalMessage, suggestCommitments } from "@/lib/domain/commitments";
import { addDays, weekEnd, weekStart } from "@/lib/domain/dates";
import { ValidationError } from "./errors";
import { listGoals } from "./goals";
import { raiseNextLimit } from "./keeps";
import { skipTask } from "./tasks";

export interface WeekPlan {
  weekStart: string;
  weekEnd: string;
  limit: number;
  committed: number;
  kept: number;
  provisional: boolean;
  autoPicked: boolean;
  closedAt: string | null;
}
/** `kept` is frozen when the week closes; null while it is open. */
export interface Commitment { id: number; weekStart: string; goalId: number | null; title: string; kept?: boolean | null }
export interface ClosedItem extends Commitment { kept: boolean; recurrenceId: number | null }

interface PlanRow { week_start: string; week_end: string; task_limit: number; committed: number; kept: number; provisional: number; auto_picked: number; opened_on: string; closed_at: string | null }
const toPlan = (r: PlanRow): WeekPlan => ({
  weekStart: r.week_start, weekEnd: r.week_end, limit: r.task_limit, committed: r.committed, kept: r.kept,
  provisional: r.provisional === 1, autoPicked: r.auto_picked === 1, closedAt: r.closed_at,
});

const isOpenStatus = (s: string | null | undefined) => s === "planned" || s === "in_progress";

async function planRow(db: D1Database, ws: string) {
  return db.prepare("SELECT * FROM week_plans WHERE week_start = ?").bind(ws).first<PlanRow>();
}

/** The week whose days include `day`, whatever the week-start setting is now. */
async function rowContaining(db: D1Database, day: string) {
  return db.prepare("SELECT * FROM week_plans WHERE week_start <= ?1 AND week_end >= ?1 ORDER BY week_start DESC LIMIT 1").bind(day).first<PlanRow>();
}

export async function getWeekPlan(db: D1Database, ws: string): Promise<WeekPlan | null> {
  const r = await planRow(db, ws);
  return r ? toPlan(r) : null;
}

export async function listCommitments(db: D1Database, ws: string): Promise<Commitment[]> {
  const { results } = await db
    .prepare("SELECT id, week_start, goal_id, title, kept FROM week_commitments WHERE week_start = ? ORDER BY id")
    .bind(ws)
    .all<{ id: number; week_start: string; goal_id: number | null; title: string; kept: number | null }>();
  return results.map((r) => ({ id: r.id, weekStart: r.week_start, goalId: r.goal_id, title: r.title, kept: r.kept == null ? null : r.kept === 1 }));
}

/** Live score of a week's promises. A promise whose task is gone is not kept. */
async function liveScore(db: D1Database, ws: string): Promise<{ committed: number; kept: number }> {
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS committed, COALESCE(SUM(CASE WHEN g.status = 'completed' THEN 1 ELSE 0 END), 0) AS kept
       FROM week_commitments c LEFT JOIN goals g ON g.id = c.goal_id WHERE c.week_start = ?`,
    )
    .bind(ws)
    .first<{ committed: number; kept: number }>();
  return { committed: r?.committed ?? 0, kept: r?.kept ?? 0 };
}

/**
 * Freezes a week. A promise is kept only if its task is completed and was ticked (by the client's date) on or
 * before the week's last day: a late tick doesn't count; an offline tick that arrives late does (creditLateKeep).
 * Then the week after it gets any bigger limit this week earned. Safe to repeat.
 */
async function closeWeek(db: D1Database, row: PlanRow): Promise<void> {
  await db.batch([
    db.prepare(
      `UPDATE week_commitments SET kept = CASE WHEN
         EXISTS (SELECT 1 FROM goals g WHERE g.id = week_commitments.goal_id AND g.status = 'completed')
         AND EXISTS (SELECT 1 FROM activity_events e WHERE e.goal_id = week_commitments.goal_id AND e.kind = 'completed' AND e.day <= ?1)
       THEN 1 ELSE 0 END
       WHERE week_start = ?2`,
    ).bind(row.week_end, row.week_start),
    db.prepare(
      `UPDATE week_plans SET
         committed = (SELECT COUNT(*) FROM week_commitments WHERE week_start = ?1),
         kept = (SELECT COUNT(*) FROM week_commitments WHERE week_start = ?1 AND kept = 1),
         provisional = 0, closed_at = datetime('now')
       WHERE week_start = ?1 AND closed_at IS NULL`,
    ).bind(row.week_start),
  ]);
  await raiseNextLimit(db, row.week_start);
}

/** The limit a new week earns: from the last closed week before it that had promises, or the first-week limit. */
async function earnedLimit(db: D1Database, before: string): Promise<number> {
  const last = await db
    .prepare("SELECT committed, kept, task_limit FROM week_plans WHERE closed_at IS NOT NULL AND committed > 0 AND week_start < ? ORDER BY week_start DESC LIMIT 1")
    .bind(before)
    .first<{ committed: number; kept: number; task_limit: number }>();
  return nextLimit(last ? { committed: last.committed, kept: last.kept, limit: last.task_limit } : null);
}

/** The limit a week that hasn't started yet will have: earned from the week before it, as it stands now. */
export async function upcomingLimit(db: D1Database, ws: string): Promise<number> {
  const row = await planRow(db, ws);
  if (row) return row.task_limit;
  const prev = await db.prepare("SELECT * FROM week_plans WHERE week_end < ? ORDER BY week_start DESC LIMIT 1").bind(ws).first<PlanRow>();
  if (!prev) return earnedLimit(db, ws);
  if (prev.closed_at) return nextLimit({ committed: prev.committed, kept: prev.kept, limit: prev.task_limit });
  return nextLimit({ ...(await liveScore(db, prev.week_start)), limit: prev.task_limit });
}

/** Weekly goals due between two dates (inclusive), the pool promises are chosen from. Routines and day tasks never are. */
async function weekPool(db: D1Database, from: string, to: string) {
  const goals = await listGoals(db);
  return { goals, pool: goals.filter((g) => g.horizon === "week" && g.endDate >= from && g.endDate <= to) };
}

/** A new week's dates: from the setting's week start, but never overlapping the week before it. */
async function newWeekRange(db: D1Database, day: string): Promise<{ start: string; end: string }> {
  let start = weekStart(day);
  const end = weekEnd(day);
  const prev = await db.prepare("SELECT MAX(week_end) AS e FROM week_plans WHERE week_start < ?").bind(end).first<{ e: string | null }>();
  if (prev?.e && prev.e >= start) start = addDays(prev.e, 1);
  return { start, end };
}

/**
 * Opens and closes weeks lazily. Closes every open week that has ended, locks the coach's pick once the day it
 * was made has passed, and opens the current week with its earned limit and a provisional pick. Safe to call
 * from two devices at once, and after the week-start setting changes.
 */
export async function ensureWeek(db: D1Database, today: string): Promise<WeekPlan> {
  const { results: ended } = await db.prepare("SELECT * FROM week_plans WHERE closed_at IS NULL AND week_end < ? ORDER BY week_start").bind(today).all<PlanRow>();
  for (const r of ended) await closeWeek(db, r);

  const existing = await rowContaining(db, today);
  if (existing) {
    if (existing.provisional === 1 && existing.closed_at == null && today > existing.opened_on) {
      await db.prepare("UPDATE week_plans SET provisional = 0, auto_picked = 1 WHERE week_start = ? AND provisional = 1").bind(existing.week_start).run();
      return toPlan((await planRow(db, existing.week_start))!);
    }
    return toPlan(existing);
  }

  const { start, end } = await newWeekRange(db, today);
  const limit = await earnedLimit(db, start);
  const { goals, pool } = await weekPool(db, start, end);
  const byId = new Map(goals.map((g) => [g.id, g]));
  const picks = suggestCommitments(pool, goals, limit, today);
  // The row and its provisional pick go in one batch, and the pick only lands while the row is still
  // provisional, so a choice saved at the same moment is never overwritten.
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO week_plans (week_start, week_end, task_limit, provisional, opened_on) VALUES (?, ?, ?, 1, ?)").bind(start, end, limit, today),
    ...picks.map((id) =>
      db.prepare(
        `INSERT OR IGNORE INTO week_commitments (week_start, goal_id, title)
         SELECT ?1, ?2, ?3 WHERE (SELECT provisional FROM week_plans WHERE week_start = ?1) = 1`,
      ).bind(start, id, byId.get(id)!.title)),
  ]);
  return toPlan((await planRow(db, start))!);
}

async function openRow(db: D1Database, ws: string): Promise<PlanRow> {
  const row = await planRow(db, ws);
  if (!row) throw new ValidationError("That week has not been opened yet.");
  if (row.closed_at) throw new ValidationError("That week is closed.");
  return row;
}

/**
 * Saves her choice for a week. While the pick is still provisional, open picks can be swapped; once confirmed,
 * choosing again can only add. A promise already kept or marked not done always stays. Only open weekly goals due
 * that week can be added, and never more than the week has earned.
 */
export async function chooseCommitments(db: D1Database, ws: string, goalIds: number[], today: string): Promise<WeekPlan> {
  if (ws > weekStart(today) && !(await planRow(db, ws))) {
    // Choosing next week from the review, before it starts.
    const limit = await upcomingLimit(db, ws);
    await db.prepare("INSERT OR IGNORE INTO week_plans (week_start, week_end, task_limit, provisional, opened_on) VALUES (?, ?, ?, 0, ?)").bind(ws, weekEnd(ws), limit, today).run();
  }
  const row = await openRow(db, ws);
  const { results: existing } = await db
    .prepare("SELECT c.goal_id, g.status FROM week_commitments c LEFT JOIN goals g ON g.id = c.goal_id WHERE c.week_start = ?")
    .bind(ws)
    .all<{ goal_id: number | null; status: string | null }>();
  const had = new Set(existing.map((e) => e.goal_id));
  const locked = existing.filter((e) => row.provisional === 0 || !isOpenStatus(e.status));

  const { pool } = await weekPool(db, row.week_start, row.week_end);
  const inWeek = new Map(pool.map((g) => [g.id, g]));
  const wanted = [...new Set(goalIds)];
  for (const id of wanted) {
    if (had.has(id)) continue;
    const g = inWeek.get(id);
    if (!g || !isOpenStatus(g.status)) throw new ValidationError("Only an open weekly goal for that week can be promised.");
  }
  const keep = new Set<number>([...locked.map((e) => e.goal_id).filter((id): id is number => id != null), ...wanted]);
  const orphans = locked.filter((e) => e.goal_id == null).length; // a promise whose task was deleted still counts
  if (!hasRoom(row.task_limit, keep.size + orphans - 1)) throw new ValidationError(refusalMessage(row.task_limit));

  const removed = existing.filter((e) => e.goal_id != null && !keep.has(e.goal_id)).map((e) => e.goal_id!);
  const added = wanted.filter((id) => !had.has(id));
  await db.batch([
    ...removed.map((id) => db.prepare("DELETE FROM week_commitments WHERE week_start = ? AND goal_id = ?").bind(ws, id)),
    ...added.map((id) => db.prepare("INSERT OR IGNORE INTO week_commitments (week_start, goal_id, title) VALUES (?, ?, ?)").bind(ws, id, inWeek.get(id)!.title)),
    db.prepare("UPDATE week_plans SET provisional = 0, auto_picked = 0 WHERE week_start = ?").bind(ws),
  ]);
  return toPlan((await planRow(db, ws))!);
}

/** Makes one more open task a promise for its week, if the week has room. Safe to repeat. */
export async function promise(db: D1Database, goalId: number, today: string): Promise<WeekPlan> {
  await ensureWeek(db, today);
  const g = await db.prepare("SELECT horizon, end_date, title, status FROM goals WHERE id = ?").bind(goalId).first<{ horizon: string; end_date: string; title: string; status: string }>();
  if (!g || g.horizon !== "week") throw new ValidationError("Only a weekly goal can be a promise.");
  const found = await rowContaining(db, g.end_date);
  if (!found) throw new ValidationError("That week has not been opened yet.");
  const row = await openRow(db, found.week_start);
  const had = await db.prepare("SELECT 1 AS x FROM week_commitments WHERE week_start = ? AND goal_id = ?").bind(row.week_start, goalId).first();
  if (!had) {
    if (!isOpenStatus(g.status)) throw new ValidationError("Only an open weekly goal can be promised.");
    // Insert only while there is room, in one statement, so two taps at once can't go over the limit.
    const r = await db
      .prepare(
        `INSERT OR IGNORE INTO week_commitments (week_start, goal_id, title)
         SELECT ?1, ?2, ?3 WHERE ?4 = 0 OR (SELECT COUNT(*) FROM week_commitments WHERE week_start = ?1) < ?4`,
      )
      .bind(row.week_start, goalId, g.title, row.task_limit)
      .run();
    if (r.meta.changes === 0) throw new ValidationError(refusalMessage(row.task_limit));
  }
  return toPlan((await planRow(db, row.week_start))!);
}

/** The evening check-in: every routine session due today that is still open becomes "not done". On the week's last day the week closes. */
export async function closeToday(db: D1Database, today: string): Promise<{ skipped: number; weekClosed: boolean }> {
  const row = await rowContaining(db, today);
  if (!row || row.closed_at) return { skipped: 0, weekClosed: false };
  const { results } = await db
    .prepare(
      `SELECT id FROM goals WHERE horizon = 'day' AND recurrence_id IS NOT NULL AND end_date = ? AND status IN ('planned','in_progress')`,
    )
    .bind(today)
    .all<{ id: number }>();
  for (const r of results) await skipTask(db, r.id, today);
  const weekClosed = today === row.week_end;
  if (weekClosed) await closeWeek(db, row);
  return { skipped: results.length, weekClosed };
}

/** Goal ids promised in weeks that are still open. */
export async function committedOpenGoalIds(db: D1Database): Promise<Set<number>> {
  const { results } = await db
    .prepare("SELECT c.goal_id FROM week_commitments c JOIN week_plans p ON p.week_start = c.week_start WHERE p.closed_at IS NULL AND c.goal_id IS NOT NULL")
    .all<{ goal_id: number }>();
  return new Set(results.map((r) => r.goal_id));
}

/** Closed weeks, newest first, with each promise's frozen result. */
export async function listClosedWeeks(db: D1Database): Promise<(WeekPlan & { items: ClosedItem[] })[]> {
  const { results: rows } = await db.prepare("SELECT * FROM week_plans WHERE closed_at IS NOT NULL ORDER BY week_start DESC").all<PlanRow>();
  const { results: items } = await db
    .prepare(
      `SELECT c.id, c.week_start, c.goal_id, c.title, c.kept, g.recurrence_id FROM week_commitments c
       JOIN week_plans p ON p.week_start = c.week_start LEFT JOIN goals g ON g.id = c.goal_id
       WHERE p.closed_at IS NOT NULL ORDER BY c.id`,
    )
    .all<{ id: number; week_start: string; goal_id: number | null; title: string; kept: number | null; recurrence_id: number | null }>();
  return rows.map((r) => ({
    ...toPlan(r),
    items: items
      .filter((i) => i.week_start === r.week_start)
      .map((i) => ({ id: i.id, weekStart: i.week_start, goalId: i.goal_id, title: i.title, kept: i.kept === 1, recurrenceId: i.recurrence_id })),
  }));
}
