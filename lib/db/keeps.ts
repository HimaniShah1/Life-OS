import type { D1Database } from "@cloudflare/workers-types";
import { nextLimit } from "@/lib/domain/commitments";

/**
 * A closed week can still earn more for the week after it, never less: if what it froze at earns a bigger
 * limit than the next week already has, the next week gets it. A set she already chose stays valid.
 */
export async function raiseNextLimit(db: D1Database, weekStart: string): Promise<void> {
  const w = await db.prepare("SELECT committed, kept, task_limit, closed_at FROM week_plans WHERE week_start = ?").bind(weekStart).first<{ committed: number; kept: number; task_limit: number; closed_at: string | null }>();
  if (!w?.closed_at || w.committed === 0) return;
  const earned = nextLimit({ committed: w.committed, kept: w.kept, limit: w.task_limit });
  await db
    .prepare("UPDATE week_plans SET task_limit = MAX(task_limit, ?) WHERE week_start = (SELECT MIN(week_start) FROM week_plans WHERE week_start > ?) AND closed_at IS NULL")
    .bind(earned, weekStart)
    .run();
}

/**
 * A tick made inside a week that reaches the server after the week closed (an offline tick replayed later)
 * still counts for that week. `day` is the client's date for the tick.
 */
export async function creditLateKeep(db: D1Database, goalId: number, day: string): Promise<void> {
  const c = await db
    .prepare(
      `SELECT c.id, c.week_start FROM week_commitments c JOIN week_plans p ON p.week_start = c.week_start
       WHERE c.goal_id = ? AND c.kept = 0 AND p.closed_at IS NOT NULL AND p.week_start <= ? AND p.week_end >= ?`,
    )
    .bind(goalId, day, day)
    .first<{ id: number; week_start: string }>();
  if (!c) return;
  await db.batch([
    db.prepare("UPDATE week_commitments SET kept = 1 WHERE id = ? AND kept = 0").bind(c.id),
    db.prepare("UPDATE week_plans SET kept = (SELECT COUNT(*) FROM week_commitments WHERE week_start = ?1 AND kept = 1) WHERE week_start = ?1").bind(c.week_start),
  ]);
  await raiseNextLimit(db, c.week_start);
}
