import type { D1Database } from "@cloudflare/workers-types";
import type { AreaKey } from "@/lib/domain/areas";
import type { Goal, Horizon } from "@/lib/domain/types";
import { NotFoundError, ValidationError } from "./errors";

export { NotFoundError, ValidationError };

export interface GoalRow {
  id: number;
  parent_id: number | null;
  horizon: Horizon;
  title: string;
  start_date: string;
  end_date: string;
  target: number;
  current: number;
  unit: string;
  est_hours: number;
  actual_hours: number;
  area: string;
  completed_at: string | null;
  created_at: string;
}

export type StoredGoal = Goal & { completedAt: string | null };

export interface NewGoal {
  parentId?: number | null;
  horizon: Horizon;
  title: string;
  startDate: string;
  endDate: string;
  target?: number;
  current?: number;
  unit?: string;
  estHours?: number;
  area?: AreaKey;
  /** Set by the offline queue so a replayed write is applied once. */
  clientOpId?: string;
}

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];

const toGoal = (r: GoalRow): StoredGoal => ({
  id: r.id,
  parentId: r.parent_id,
  horizon: r.horizon,
  title: r.title,
  startDate: r.start_date,
  endDate: r.end_date,
  target: r.target,
  current: r.current,
  unit: r.unit,
  estHours: r.est_hours,
  actualHours: r.actual_hours,
  area: r.area as AreaKey,
  completedAt: r.completed_at,
  createdAt: r.created_at,
});

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-31). */
function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

const clamp = (s: string, lo: string, hi: string) => (s < lo ? lo : s > hi ? hi : s);
const finite = (n: unknown, name: string): number => {
  if (typeof n !== "number" || !Number.isFinite(n)) throw new ValidationError(`${name} must be a number`);
  return n;
};

async function getRow(db: D1Database, id: number): Promise<GoalRow | null> {
  return db.prepare("SELECT * FROM goals WHERE id = ?").bind(id).first<GoalRow>();
}

export async function listGoals(db: D1Database): Promise<StoredGoal[]> {
  const { results } = await db.prepare("SELECT * FROM goals ORDER BY start_date, id").all<GoalRow>();
  return results.map(toGoal);
}

/** Checks one goal's fields and clamps its dates into the parent's range. Returns the safe values. */
async function validate(db: D1Database, g: Omit<StoredGoal, "id" | "createdAt" | "completedAt"> & { id?: number }) {
  if (typeof g.title !== "string" || !g.title.trim()) throw new ValidationError("title is required");
  if (!HORIZONS.includes(g.horizon)) throw new ValidationError("horizon must be year, month, week or day");
  if (!isDate(g.startDate) || !isDate(g.endDate)) throw new ValidationError("dates must be YYYY-MM-DD");
  if (g.endDate < g.startDate) throw new ValidationError("end date is before start date");
  if (finite(g.target, "target") <= 0) throw new ValidationError("target must be more than 0");
  finite(g.current, "current");
  if (finite(g.estHours, "estHours") < 0) throw new ValidationError("estHours cannot be negative");
  if (finite(g.actualHours, "actualHours") < 0) throw new ValidationError("actualHours cannot be negative");
  if (typeof g.area !== "string" || !g.area.trim()) throw new ValidationError("area is invalid");

  let { startDate, endDate } = g;
  if (g.parentId != null) {
    if (g.id != null && g.parentId === g.id) throw new ValidationError("a goal cannot be its own parent");
    const parent = await getRow(db, g.parentId);
    if (!parent) throw new ValidationError("parent goal does not exist");
    // A parent that is this goal's own descendant would form a loop.
    if (g.id != null) {
      let cursor: GoalRow | null = parent;
      for (let i = 0; cursor && i < 50; i++) {
        if (cursor.parent_id === g.id) throw new ValidationError("a goal cannot sit under its own child");
        cursor = cursor.parent_id == null ? null : await getRow(db, cursor.parent_id);
      }
    }
    startDate = clamp(startDate, parent.start_date, parent.end_date);
    endDate = clamp(endDate, parent.start_date, parent.end_date);
  }
  return { startDate, endDate };
}

export async function createGoal(db: D1Database, input: NewGoal): Promise<StoredGoal> {
  if (input.clientOpId) {
    const prior = await db.prepare("SELECT * FROM goals WHERE client_op_id = ?").bind(input.clientOpId).first<GoalRow>();
    if (prior) return toGoal(prior);
  }
  const g = {
    parentId: input.parentId ?? null,
    horizon: input.horizon,
    title: input.title,
    startDate: input.startDate,
    endDate: input.endDate,
    target: input.target ?? 1,
    current: input.current ?? 0,
    unit: input.unit ?? "",
    estHours: input.estHours ?? 0,
    actualHours: 0,
    area: input.area ?? ("life" as AreaKey),
    createdAt: "",
  };
  const { startDate, endDate } = await validate(db, g);
  const done = g.current >= g.target;
  const row = await db
    .prepare(
      `INSERT INTO goals (parent_id, horizon, title, start_date, end_date, target, current, unit, est_hours, area, completed_at, client_op_id)
       VALUES (?,?,?,?,?,?,?,?,?,?,${done ? "datetime('now')" : "NULL"},?) RETURNING *`,
    )
    .bind(g.parentId, g.horizon, g.title.trim(), startDate, endDate, g.target, g.current, g.unit, g.estHours, g.area, input.clientOpId ?? null)
    .first<GoalRow>();
  return toGoal(row!);
}

const PATCHABLE = [
  "parentId", "horizon", "title", "startDate", "endDate", "target",
  "current", "unit", "estHours", "actualHours", "area",
] as const;

export async function updateGoal(db: D1Database, id: number, patch: Partial<Goal>): Promise<StoredGoal> {
  const existing = await getRow(db, id);
  if (!existing) throw new NotFoundError("goal not found");
  const merged: StoredGoal = { ...toGoal(existing) };
  for (const k of PATCHABLE) {
    if (k in patch && (patch as Record<string, unknown>)[k] !== undefined) {
      (merged as unknown as Record<string, unknown>)[k] = (patch as Record<string, unknown>)[k];
    }
  }
  const { startDate, endDate } = await validate(db, merged);
  const complete = merged.current >= merged.target;
  const row = await db
    .prepare(
      `UPDATE goals SET parent_id=?, horizon=?, title=?, start_date=?, end_date=?, target=?, current=?, unit=?,
         est_hours=?, actual_hours=?, area=?,
         completed_at = CASE WHEN ? = 1 THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
       WHERE id=? RETURNING *`,
    )
    .bind(
      merged.parentId, merged.horizon, merged.title.trim(), startDate, endDate, merged.target, merged.current,
      merged.unit, merged.estHours, merged.actualHours, merged.area, complete ? 1 : 0, id,
    )
    .first<GoalRow>();
  await clampChildren(db, id, startDate, endDate);
  return toGoal(row!);
}

/** Pulls every descendant's dates back inside the range, level by level. */
async function clampChildren(db: D1Database, parentId: number, start: string, end: string) {
  const { results } = await db.prepare("SELECT id FROM goals WHERE parent_id = ?").bind(parentId).all<{ id: number }>();
  for (const { id } of results) {
    // start/end of each child are clamped with scalar min/max, then its own children follow.
    const row = await db
      .prepare(
        `UPDATE goals SET
           start_date = MIN(MAX(start_date, ?1), ?2),
           end_date   = MIN(MAX(end_date, ?1), ?2)
         WHERE id = ?3 RETURNING start_date, end_date`,
      )
      .bind(start, end, id)
      .first<{ start_date: string; end_date: string }>();
    if (row) await clampChildren(db, id, row.start_date, row.end_date);
  }
}

export async function deleteGoal(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM goals WHERE id = ?").bind(id).run();
}
