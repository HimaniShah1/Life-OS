import type { D1Database } from "@cloudflare/workers-types";

export type ActivityKind = "completed" | "reopened" | "carried" | "dropped" | "skipped" | "started";

export interface ActivityEvent {
  id: number;
  kind: ActivityKind;
  goalId: number | null;
  title: string;
  minutes: number;
  day: string;
  detail: string;
  createdAt: string;
}

interface Row {
  id: number; kind: ActivityKind; goal_id: number | null; title: string; minutes: number; day: string; detail: string; created_at: string;
}

/** Appends one event. History is only ever written here, as work really happens. */
export async function logActivity(
  db: D1Database,
  e: { kind: ActivityKind; goalId: number | null; title: string; minutes?: number; day: string; detail?: string },
): Promise<void> {
  await db
    .prepare("INSERT INTO activity_events (kind, goal_id, title, minutes, day, detail) VALUES (?,?,?,?,?,?)")
    .bind(e.kind, e.goalId, e.title, Math.round(e.minutes ?? 0), e.day, e.detail ?? "")
    .run();
}

export async function listActivity(db: D1Database, opts: { limit?: number; fromDay?: string } = {}): Promise<ActivityEvent[]> {
  const limit = Math.min(500, Math.max(1, opts.limit ?? 200));
  const { results } = await db
    .prepare(
      `SELECT * FROM activity_events ${opts.fromDay ? "WHERE day >= ?" : ""} ORDER BY day DESC, id DESC LIMIT ?`,
    )
    .bind(...(opts.fromDay ? [opts.fromDay, limit] : [limit]))
    .all<Row>();
  return results.map((r) => ({ id: r.id, kind: r.kind, goalId: r.goal_id, title: r.title, minutes: r.minutes, day: r.day, detail: r.detail, createdAt: r.created_at }));
}
