import type { D1Database } from "@cloudflare/workers-types";
import { nextLimit, refusalMessage, suggestCommitments } from "@/lib/domain/commitments";
import { addDays, weekEnd, weekStart } from "@/lib/domain/dates";
import { ValidationError } from "./errors";
import { listGoals } from "./goals";
import { skipTask } from "./tasks";

export interface WeekPlan {
  weekStart: string;
  limit: number;
  committed: number;
  kept: number;
  provisional: boolean;
  autoPicked: boolean;
  closedAt: string | null;
}
export interface Commitment { id: number; weekStart: string; goalId: number | null; title: string }
export interface ClosedItem extends Commitment { kept: boolean; recurrenceId: number | null }

interface PlanRow { week_start: string; task_limit: number; committed: number; kept: number; provisional: number; auto_picked: number; opened_on: string; closed_at: string | null }
const toPlan = (r: PlanRow): WeekPlan => ({
  weekStart: r.week_start, limit: r.task_limit, committed: r.committed, kept: r.kept,
  provisional: r.provisional === 1, autoPicked: r.auto_picked === 1, closedAt: r.closed_at,
});

async function planRow(db: D1Database, ws: string) {
  return db.prepare("SELECT * FROM week_plans WHERE week_start = ?").bind(ws).first<PlanRow>();
}

export async function getWeekPlan(db: D1Database, ws: string): Promise<WeekPlan | null> {
  const r = await planRow(db, ws);
  return r ? toPlan(r) : null;
}

export async function listCommitments(db: D1Database, ws: string): Promise<Commitment[]> {
  const { results } = await db
    .prepare("SELECT id, week_start, goal_id, title FROM week_commitments WHERE week_start = ? ORDER BY id")
    .bind(ws)
    .all<{ id: number; week_start: string; goal_id: number | null; title: string }>();
  return results.map((r) => ({ id: r.id, weekStart: r.week_start, goalId: r.goal_id, title: r.title }));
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

/** Freezes a week: each promise's result, the totals and the close time. Safe to repeat. */
async function closeWeek(db: D1Database, ws: string): Promise<void> {
  const s = await liveScore(db, ws);
  await db.batch([
    db.prepare(
      `UPDATE week_commitments SET kept = COALESCE((SELECT CASE WHEN status = 'completed' THEN 1 ELSE 0 END FROM goals WHERE goals.id = week_commitments.goal_id), 0)
       WHERE week_start = ?`,
    ).bind(ws),
    db.prepare("UPDATE week_plans SET committed = ?, kept = ?, provisional = 0, closed_at = datetime('now') WHERE week_start = ? AND closed_at IS NULL")
      .bind(s.committed, s.kept, ws),
  ]);
}

/** The limit a new week earns: from the last closed week that had promises, or the first-week limit. */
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
  const prev = await planRow(db, addDays(ws, -7));
  if (!prev) return earnedLimit(db, ws);
  if (prev.closed_at) return nextLimit({ committed: prev.committed, kept: prev.kept, limit: prev.task_limit });
  return nextLimit({ ...(await liveScore(db, prev.week_start)), limit: prev.task_limit });
}

/** Day tasks due in a week, the pool promises are chosen from. */
async function weekPool(db: D1Database, ws: string) {
  const goals = await listGoals(db);
  const end = weekEnd(ws);
  return { goals, pool: goals.filter((g) => g.horizon === "day" && g.endDate >= ws && g.endDate <= end) };
}

/**
 * Opens and closes weeks lazily. Closes every past open week, locks the coach's pick once the day it was made
 * has passed, and opens the current week with its earned limit and a provisional pick. Safe to call from two
 * devices at once.
 */
export async function ensureWeek(db: D1Database, today: string): Promise<WeekPlan> {
  const ws = weekStart(today);
  const { results: open } = await db
    .prepare("SELECT week_start FROM week_plans WHERE closed_at IS NULL AND week_start < ?")
    .bind(ws)
    .all<{ week_start: string }>();
  for (const r of open) await closeWeek(db, r.week_start);

  const existing = await planRow(db, ws);
  if (existing) {
    if (existing.provisional === 1 && existing.closed_at == null && today > existing.opened_on) {
      await db.prepare("UPDATE week_plans SET provisional = 0, auto_picked = 1 WHERE week_start = ? AND provisional = 1").bind(ws).run();
      return toPlan((await planRow(db, ws))!);
    }
    return toPlan(existing);
  }

  const limit = await earnedLimit(db, ws);
  const made = await db
    .prepare("INSERT OR IGNORE INTO week_plans (week_start, task_limit, provisional, opened_on) VALUES (?, ?, 1, ?)")
    .bind(ws, limit, today)
    .run();
  if (made.meta.changes > 0) {
    const { goals, pool } = await weekPool(db, ws);
    const byId = new Map(goals.map((g) => [g.id, g]));
    const picks = suggestCommitments(pool, goals, limit, today);
    if (picks.length) {
      await db.batch(picks.map((id) =>
        db.prepare("INSERT OR IGNORE INTO week_commitments (week_start, goal_id, title) VALUES (?, ?, ?)").bind(ws, id, byId.get(id)!.title)));
    }
  }
  return toPlan((await planRow(db, ws))!);
}

async function openRow(db: D1Database, ws: string): Promise<PlanRow> {
  const row = await planRow(db, ws);
  if (!row) throw new ValidationError("That week has not been opened yet.");
  if (row.closed_at) throw new ValidationError("That week is closed.");
  return row;
}

/** Saves her choice for a week, replacing whatever was there. Refuses more than the week has earned. */
export async function chooseCommitments(db: D1Database, ws: string, goalIds: number[], today: string): Promise<WeekPlan> {
  if (ws > weekStart(today) && !(await planRow(db, ws))) {
    const limit = await upcomingLimit(db, ws);
    await db.prepare("INSERT OR IGNORE INTO week_plans (week_start, task_limit, provisional, opened_on) VALUES (?, ?, 0, ?)").bind(ws, limit, today).run();
  }
  const row = await openRow(db, ws);
  const ids = [...new Set(goalIds)];
  if (ids.length > row.task_limit) throw new ValidationError(refusalMessage(row.task_limit));
  const { pool } = await weekPool(db, ws);
  const inWeek = new Map(pool.map((g) => [g.id, g]));
  for (const id of ids) if (!inWeek.has(id)) throw new ValidationError("Only tasks due that week can be promised.");
  await db.batch([
    db.prepare("DELETE FROM week_commitments WHERE week_start = ?").bind(ws),
    ...ids.map((id) => db.prepare("INSERT INTO week_commitments (week_start, goal_id, title) VALUES (?, ?, ?)").bind(ws, id, inWeek.get(id)!.title)),
    db.prepare("UPDATE week_plans SET provisional = 0, auto_picked = 0 WHERE week_start = ?").bind(ws),
  ]);
  return toPlan((await planRow(db, ws))!);
}

/** Makes one more task a promise for its week, if the week has room. */
export async function promise(db: D1Database, goalId: number, today: string): Promise<WeekPlan> {
  await ensureWeek(db, today);
  const g = await db.prepare("SELECT horizon, end_date, title FROM goals WHERE id = ?").bind(goalId).first<{ horizon: string; end_date: string; title: string }>();
  if (!g || g.horizon !== "day") throw new ValidationError("Only a day task can be a promise.");
  const ws = weekStart(g.end_date);
  const row = await openRow(db, ws);
  const had = await db.prepare("SELECT 1 AS x FROM week_commitments WHERE week_start = ? AND goal_id = ?").bind(ws, goalId).first();
  if (!had) {
    const { committed } = await liveScore(db, ws);
    if (committed >= row.task_limit) throw new ValidationError(refusalMessage(row.task_limit));
    await db.prepare("INSERT OR IGNORE INTO week_commitments (week_start, goal_id, title) VALUES (?, ?, ?)").bind(ws, goalId, g.title).run();
  }
  return toPlan((await planRow(db, ws))!);
}

/** Every promise due today that is still open becomes "not done". On the week's last day the week closes. */
export async function closeToday(db: D1Database, today: string): Promise<{ skipped: number; weekClosed: boolean }> {
  const ws = weekStart(today);
  const { results } = await db
    .prepare(
      `SELECT g.id FROM week_commitments c JOIN goals g ON g.id = c.goal_id
       WHERE c.week_start = ? AND g.end_date = ? AND g.status IN ('planned','in_progress')`,
    )
    .bind(ws, today)
    .all<{ id: number }>();
  for (const r of results) await skipTask(db, r.id, today);
  const weekClosed = today === weekEnd(ws) && (await planRow(db, ws)) != null;
  if (weekClosed) await closeWeek(db, ws);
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

