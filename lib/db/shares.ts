import type { D1Database } from "@cloudflare/workers-types";
import type { Goal } from "@/lib/domain/types";

/** The count each goal started `day` with. The first look of the day records it; later looks only read it. */
export async function dayStarts(db: D1Database, goals: Goal[], day: string): Promise<Map<number, number>> {
  if (!goals.length) return new Map();
  await db.batch(goals.map((g) => db.prepare("INSERT OR IGNORE INTO day_starts (goal_id, day, start_current) VALUES (?,?,?)").bind(g.id, day, g.current)));
  const { results } = await db.prepare("SELECT goal_id, start_current FROM day_starts WHERE day = ?").bind(day).all<{ goal_id: number; start_current: number }>();
  return new Map(results.map((r) => [r.goal_id, r.start_current]));
}
