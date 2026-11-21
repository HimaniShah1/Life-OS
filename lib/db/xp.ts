import type { D1Database } from "@cloudflare/workers-types";
import { levelFor, streak, xpEligible, xpForGoal } from "@/lib/domain/gamify";
import type { Goal } from "@/lib/domain/types";

type G = Pick<Goal, "id" | "horizon" | "estMinutes" | "status">;

/**
 * Keeps one XP event per finished day or week goal. Finishing twice awards once, and reopening removes it.
 * Returns the points awarded by this call (0 when nothing new was awarded). `day` is the client's local date.
 * The numbers come from XP_RULES, never from here.
 */
export async function awardXP(db: D1Database, goal: G, day: string): Promise<number> {
  if (goal.status !== "completed" || !xpEligible(goal)) {
    await db.prepare("DELETE FROM xp_events WHERE goal_id = ?").bind(goal.id).run();
    return 0;
  }
  const points = xpForGoal(goal);
  const res = await db
    .prepare("INSERT OR IGNORE INTO xp_events (goal_id, reason, points, day) VALUES (?, 'completed', ?, ?)")
    .bind(goal.id, points, day)
    .run();
  if (res.meta.changes > 0) return points;
  // Already awarded. Keep the points in step if the estimate changed, but never move the day.
  await db.prepare("UPDATE xp_events SET points = ? WHERE goal_id = ?").bind(points, goal.id).run();
  return 0;
}

export interface XpSummary {
  totalXp: number;
  streak: number;
  level: number;
  intoLevel: number;
  toNext: number;
  /** Days that had an XP-earning completion, newest first. Real events only. */
  history: { goalId: number; title: string; points: number; day: string }[];
}

export async function getXpSummary(db: D1Database, today: string): Promise<XpSummary> {
  const { results } = await db
    .prepare(
      `SELECT e.goal_id AS goalId, g.title AS title, e.points AS points, e.day AS day
       FROM xp_events e JOIN goals g ON g.id = e.goal_id ORDER BY e.day DESC, e.id DESC`,
    )
    .all<{ goalId: number; title: string; points: number; day: string }>();
  const totalXp = results.reduce((s, r) => s + r.points, 0);
  return { totalXp, streak: streak(results.map((r) => r.day), today), ...levelFor(totalXp), history: results.slice(0, 50) };
}
