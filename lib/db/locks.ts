import type { D1Database } from "@cloudflare/workers-types";
import { ValidationError } from "./errors";

export const LOCKED_MESSAGE = "This is a promise for this week. You can drop it, but it counts as not kept.";

/**
 * A promise in a week that is still open can't be moved, deleted or carried. Deleting also checks every goal
 * underneath, since a delete cascades to them. Dropping stays allowed and counts as not kept.
 */
export async function assertUnlocked(db: D1Database, goalId: number, change: "date" | "delete" | "carry"): Promise<void> {
  const scope =
    change === "delete"
      ? `WITH RECURSIVE tree(id) AS (SELECT ?1 UNION ALL SELECT g.id FROM goals g JOIN tree t ON g.parent_id = t.id) SELECT id FROM tree`
      : `SELECT ?1`;
  const hit = await db
    .prepare(
      `SELECT 1 AS x FROM week_commitments c JOIN week_plans p ON p.week_start = c.week_start
       WHERE p.closed_at IS NULL AND c.goal_id IN (${scope}) LIMIT 1`,
    )
    .bind(goalId)
    .first();
  if (hit) throw new ValidationError(LOCKED_MESSAGE);
}
