import type { D1Database } from "@cloudflare/workers-types";
import { resolveStatus } from "@/lib/domain/status";
import { GOAL_STATUSES, type Goal, type GoalStatus, type Horizon } from "@/lib/domain/types";
import { NotFoundError, ValidationError } from "./errors";

export { NotFoundError, ValidationError };

export interface GoalRow {
  id: number;
  parent_id: number | null;
  horizon: Horizon;
  title: string;
  description: string;
  life_area_id: number | null;
  status: GoalStatus;
  start_date: string;
  end_date: string;
  estimated_minutes: number;
  actual_minutes: number;
  target: number;
  current: number;
  unit: string;
  completed_at: string | null;
  image_id: number | null;
  sort_order: number;
  priority: number;
  recurrence_id: number | null;
  carried_from_id: number | null;
  created_at: string;
  updated_at: string;
}

export type StoredGoal = Goal;

export interface NewGoal {
  parentId?: number | null;
  horizon: Horizon;
  title: string;
  description?: string;
  lifeAreaId?: number | null;
  status?: GoalStatus;
  startDate: string;
  endDate: string;
  estMinutes?: number;
  target?: number;
  current?: number;
  unit?: string;
  imageId?: number | null;
  sortOrder?: number;
  priority?: number;
  recurrenceId?: number | null;
  carriedFromId?: number | null;
  /** Set by the offline queue so a replayed write is applied once. */
  clientOpId?: string;
}

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const RANK: Record<Horizon, number> = { year: 0, month: 1, week: 2, day: 3 };

export const toGoal = (r: GoalRow): Goal => ({
  id: r.id,
  parentId: r.parent_id,
  horizon: r.horizon,
  title: r.title,
  description: r.description,
  lifeAreaId: r.life_area_id,
  status: r.status,
  startDate: r.start_date,
  endDate: r.end_date,
  estMinutes: r.estimated_minutes,
  actualMinutes: r.actual_minutes,
  target: r.target,
  current: r.current,
  unit: r.unit,
  completedAt: r.completed_at,
  imageId: r.image_id,
  sortOrder: r.sort_order,
  priority: r.priority,
  recurrenceId: r.recurrence_id,
  carriedFromId: r.carried_from_id,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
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

export async function getGoalRow(db: D1Database, id: number): Promise<GoalRow | null> {
  return db.prepare("SELECT * FROM goals WHERE id = ?").bind(id).first<GoalRow>();
}

export async function getGoal(db: D1Database, id: number): Promise<Goal | null> {
  const r = await getGoalRow(db, id);
  return r ? toGoal(r) : null;
}

export async function listGoals(db: D1Database): Promise<Goal[]> {
  const { results } = await db.prepare("SELECT * FROM goals ORDER BY start_date, sort_order, id").all<GoalRow>();
  return results.map(toGoal);
}

async function exists(db: D1Database, table: "life_areas" | "images", id: number | null): Promise<boolean> {
  if (id == null) return true;
  return (await db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).bind(id).first()) != null;
}

/** Checks one goal's fields and clamps its dates into the parent's range. Returns the safe values. */
async function validate(db: D1Database, g: Omit<Goal, "id" | "createdAt" | "updatedAt" | "completedAt"> & { id?: number }) {
  if (typeof g.title !== "string" || !g.title.trim()) throw new ValidationError("title is required");
  if (!HORIZONS.includes(g.horizon)) throw new ValidationError("horizon must be year, month, week or day");
  if (!GOAL_STATUSES.includes(g.status)) throw new ValidationError("status is not valid");
  if (!isDate(g.startDate) || !isDate(g.endDate)) throw new ValidationError("dates must be YYYY-MM-DD");
  if (g.endDate < g.startDate) throw new ValidationError("end date is before start date");
  if (finite(g.target, "target") <= 0) throw new ValidationError("target must be more than 0");
  finite(g.current, "current");
  if (finite(g.estMinutes, "estMinutes") < 0 || !Number.isInteger(g.estMinutes)) throw new ValidationError("estMinutes must be a whole number of minutes, 0 or more");
  if (finite(g.actualMinutes, "actualMinutes") < 0) throw new ValidationError("actualMinutes cannot be negative");
  if (!Number.isInteger(g.priority) || g.priority < 0 || g.priority > 3) throw new ValidationError("priority must be 0 to 3");
  if (!(await exists(db, "life_areas", g.lifeAreaId))) throw new ValidationError("life area does not exist");
  if (!(await exists(db, "images", g.imageId))) throw new ValidationError("image does not exist");

  let { startDate, endDate } = g;
  if (g.parentId != null) {
    if (g.id != null && g.parentId === g.id) throw new ValidationError("a goal cannot be its own parent");
    const parent = await getGoalRow(db, g.parentId);
    if (!parent) throw new ValidationError("parent goal does not exist");
    if (RANK[g.horizon] <= RANK[parent.horizon]) throw new ValidationError(`a ${g.horizon} cannot sit under a ${parent.horizon}`);
    // A parent that is this goal's own descendant would form a loop.
    if (g.id != null) {
      let cursor: GoalRow | null = parent;
      for (let i = 0; cursor && i < 50; i++) {
        if (cursor.parent_id === g.id) throw new ValidationError("a goal cannot sit under its own child");
        cursor = cursor.parent_id == null ? null : await getGoalRow(db, cursor.parent_id);
      }
    }
    startDate = clamp(startDate, parent.start_date, parent.end_date);
    endDate = clamp(endDate, parent.start_date, parent.end_date);
  }
  return { startDate, endDate };
}

export async function createGoal(db: D1Database, input: NewGoal): Promise<Goal> {
  if (input.clientOpId) {
    const prior = await db.prepare("SELECT * FROM goals WHERE client_op_id = ?").bind(input.clientOpId).first<GoalRow>();
    if (prior) return toGoal(prior);
  }
  const base = {
    parentId: input.parentId ?? null,
    horizon: input.horizon,
    title: input.title,
    description: input.description ?? "",
    lifeAreaId: input.lifeAreaId ?? null,
    startDate: input.startDate,
    endDate: input.endDate,
    estMinutes: input.estMinutes ?? 0,
    actualMinutes: 0,
    target: input.target ?? 1,
    current: input.current ?? 0,
    unit: input.unit ?? "",
    imageId: input.imageId ?? null,
    sortOrder: input.sortOrder ?? 0,
    priority: input.priority ?? 0,
    recurrenceId: input.recurrenceId ?? null,
    carriedFromId: input.carriedFromId ?? null,
  };
  const { status, current } = resolveStatus({ status: input.status ?? "planned", current: base.current, target: base.target, actualMinutes: 0 }, input.status);
  const g = { ...base, status, current };
  const { startDate, endDate } = await validate(db, g);
  const row = await db
    .prepare(
      `INSERT INTO goals (parent_id, horizon, title, description, life_area_id, status, start_date, end_date, estimated_minutes,
         target, current, unit, completed_at, image_id, sort_order, recurrence_id, carried_from_id, client_op_id, priority)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,${status === "completed" ? "datetime('now')" : "NULL"},?,
         COALESCE(NULLIF(?, 0), (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM goals)),?,?,?,?) RETURNING *`,
    )
    .bind(
      g.parentId, g.horizon, g.title.trim(), g.description, g.lifeAreaId, status, startDate, endDate, g.estMinutes,
      g.target, current, g.unit, g.imageId, g.sortOrder, g.recurrenceId, g.carriedFromId, input.clientOpId ?? null, g.priority,
    )
    .first<GoalRow>();
  return toGoal(row!);
}

export type GoalPatch = Partial<Pick<Goal,
  "parentId" | "horizon" | "title" | "description" | "lifeAreaId" | "status" | "startDate" | "endDate" | "estMinutes" |
  "actualMinutes" | "target" | "current" | "unit" | "imageId" | "sortOrder" | "priority">>;

const PATCHABLE = [
  "parentId", "horizon", "title", "description", "lifeAreaId", "status", "startDate", "endDate", "estMinutes",
  "actualMinutes", "target", "current", "unit", "imageId", "sortOrder", "priority",
] as const;

export async function updateGoal(db: D1Database, id: number, patch: GoalPatch): Promise<Goal> {
  const existing = await getGoalRow(db, id);
  if (!existing) throw new NotFoundError("goal not found");
  const merged: Goal = { ...toGoal(existing) };
  const rec = merged as unknown as Record<string, unknown>;
  for (const k of PATCHABLE) {
    const v = (patch as Record<string, unknown>)[k];
    if (v !== undefined) rec[k] = v;
  }
  const resolved = resolveStatus(
    { status: merged.status, current: merged.current, target: merged.target, actualMinutes: merged.actualMinutes },
    patch.status,
  );
  merged.status = resolved.status;
  merged.current = resolved.current;
  const { startDate, endDate } = await validate(db, merged);
  const row = await db
    .prepare(
      `UPDATE goals SET parent_id=?, horizon=?, title=?, description=?, life_area_id=?, status=?, start_date=?, end_date=?,
         estimated_minutes=?, actual_minutes=?, target=?, current=?, unit=?, image_id=?, sort_order=?, priority=?, updated_at=datetime('now'),
         completed_at = CASE WHEN ? = 'completed' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
       WHERE id=? RETURNING *`,
    )
    .bind(
      merged.parentId, merged.horizon, merged.title.trim(), merged.description, merged.lifeAreaId, merged.status, startDate, endDate,
      merged.estMinutes, merged.actualMinutes, merged.target, merged.current, merged.unit, merged.imageId, merged.sortOrder,
      merged.priority, merged.status, id,
    )
    .first<GoalRow>();
  await clampChildren(db, id, startDate, endDate);
  return toGoal(row!);
}

/** Moves a goal under another parent (or to the top) and, if asked, to a new place in its list. */
export async function moveGoal(db: D1Database, id: number, to: { parentId: number | null; sortOrder?: number; startDate?: string; endDate?: string }): Promise<Goal> {
  return updateGoal(db, id, { parentId: to.parentId, sortOrder: to.sortOrder, startDate: to.startDate, endDate: to.endDate });
}

/** Pulls every descendant's dates back inside the range, level by level. */
async function clampChildren(db: D1Database, parentId: number, start: string, end: string) {
  const { results } = await db.prepare("SELECT id FROM goals WHERE parent_id = ?").bind(parentId).all<{ id: number }>();
  for (const { id } of results) {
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
  // Rules filed under this goal would keep making orphan tasks, so stop them first.
  await db.prepare("UPDATE recurrence_rules SET active = 0 WHERE parent_id = ?").bind(id).run();
  await db.prepare("DELETE FROM goals WHERE id = ?").bind(id).run();
}
