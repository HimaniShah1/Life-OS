import type { D1Database } from "@cloudflare/workers-types";
import { addDays, isDateString } from "@/lib/domain/dates";
import { FREQUENCIES, generateRecurringTasks, parseWeekdays, type Frequency, type Rule } from "@/lib/domain/recurrence";
import { NotFoundError, ValidationError } from "./errors";
import { createGoal } from "./goals";

export interface RecurrenceRule extends Rule {
  id: number;
  title: string;
  description: string;
  lifeAreaId: number | null;
  parentId: number | null;
  imageId: number | null;
  estMinutes: number;
  priority: number;
  active: boolean;
}

interface Row {
  id: number; title: string; description: string; life_area_id: number | null; parent_id: number | null; image_id: number | null;
  estimated_minutes: number; priority: number; frequency: Frequency; weekdays: string; day_of_month: number | null; start_date: string; end_date: string | null; active: number;
}
const toRule = (r: Row): RecurrenceRule => ({
  id: r.id, title: r.title, description: r.description, lifeAreaId: r.life_area_id, parentId: r.parent_id, imageId: r.image_id,
  estMinutes: r.estimated_minutes, priority: r.priority, frequency: r.frequency, weekdays: parseWeekdays(r.weekdays), dayOfMonth: r.day_of_month,
  startDate: r.start_date, endDate: r.end_date, active: r.active === 1,
});

export interface NewRule {
  title: string;
  description?: string;
  lifeAreaId?: number | null;
  parentId?: number | null;
  imageId?: number | null;
  estMinutes?: number;
  priority?: number;
  frequency: Frequency;
  weekdays?: number[];
  dayOfMonth?: number | null;
  startDate: string;
  endDate?: string | null;
}

export async function listRules(db: D1Database): Promise<RecurrenceRule[]> {
  const { results } = await db.prepare("SELECT * FROM recurrence_rules ORDER BY id").all<Row>();
  return results.map(toRule);
}

export async function createRule(db: D1Database, input: NewRule): Promise<RecurrenceRule> {
  const title = (input.title ?? "").trim();
  if (!title) throw new ValidationError("title is required");
  if (!FREQUENCIES.includes(input.frequency)) throw new ValidationError("frequency must be daily, weekdays, weekly or monthly");
  if (!isDateString(input.startDate)) throw new ValidationError("start date must be YYYY-MM-DD");
  if (input.endDate != null && (!isDateString(input.endDate) || input.endDate < input.startDate)) throw new ValidationError("end date is before start date");
  const weekdays = [...new Set(input.weekdays ?? [])].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort();
  if (input.frequency === "weekdays" && weekdays.length === 0) throw new ValidationError("pick at least one weekday");
  if (input.dayOfMonth != null && (!Number.isInteger(input.dayOfMonth) || input.dayOfMonth < 1 || input.dayOfMonth > 31)) throw new ValidationError("day of month must be 1 to 31");
  const est = input.estMinutes ?? 0;
  if (!Number.isInteger(est) || est < 0) throw new ValidationError("estMinutes must be a whole number of minutes, 0 or more");
  const row = await db
    .prepare(
      `INSERT INTO recurrence_rules (title, description, life_area_id, parent_id, image_id, estimated_minutes, frequency, weekdays, day_of_month, start_date, end_date, priority)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?) RETURNING *`,
    )
    .bind(title, input.description ?? "", input.lifeAreaId ?? null, input.parentId ?? null, input.imageId ?? null, est, input.frequency, weekdays.join(","), input.dayOfMonth ?? null, input.startDate, input.endDate ?? null, input.priority ?? 0)
    .first<Row>();
  return toRule(row!);
}

/** Stops a rule. Tasks it already made stay, with their history. */
export async function endRule(db: D1Database, id: number, today: string): Promise<void> {
  const res = await db.prepare("UPDATE recurrence_rules SET active = 0, end_date = MIN(COALESCE(end_date, ?1), ?1), updated_at = datetime('now') WHERE id = ?2").bind(today, id).run();
  if (res.meta.changes === 0) throw new NotFoundError("rule not found");
  // Future instances nobody has touched are removed. Done, started or edited ones are kept.
  // A task promised in a week that is still open stays: a promise can't be deleted.
  await db
    .prepare(
      `DELETE FROM goals WHERE recurrence_id = ? AND start_date > ? AND status = 'planned' AND current = 0 AND actual_minutes = 0
       AND id NOT IN (SELECT c.goal_id FROM week_commitments c JOIN week_plans p ON p.week_start = c.week_start WHERE p.closed_at IS NULL AND c.goal_id IS NOT NULL)`,
    )
    .bind(id, today)
    .run();
}

/** How far ahead tasks are made. Short on purpose: a rule can be edited without a pile of stale rows. */
export const HORIZON_DAYS = 14;

/**
 * Creates the real day tasks for every active rule from `from` to `from + HORIZON_DAYS`.
 * One task per rule per date (a unique index enforces it), so calling this again, or from two devices, makes no duplicates.
 */
export async function generateInstances(db: D1Database, from: string, to: string = addDays(from, HORIZON_DAYS)): Promise<number> {
  let made = 0;
  for (const rule of (await listRules(db)).filter((r) => r.active)) {
    // A rule filed under a goal only makes tasks inside that goal's dates.
    const parent = rule.parentId != null ? await db.prepare("SELECT start_date, end_date FROM goals WHERE id = ?").bind(rule.parentId).first<{ start_date: string; end_date: string }>() : null;
    for (const date of generateRecurringTasks(rule, from, to)) {
      if (parent && (date < parent.start_date || date > parent.end_date)) continue;
      const had = await db.prepare("SELECT 1 AS x FROM goals WHERE recurrence_id = ? AND start_date = ?").bind(rule.id, date).first();
      if (had) continue;
      try {
        await createGoal(db, {
          horizon: "day", title: rule.title, description: rule.description, lifeAreaId: rule.lifeAreaId, imageId: rule.imageId,
          parentId: parent ? rule.parentId : null, startDate: date, endDate: date, estMinutes: rule.estMinutes, priority: rule.priority, recurrenceId: rule.id,
          clientOpId: `rule:${rule.id}:${date}`,
        });
      } catch (e) {
        // Another device made this day's task between the check and the insert. The unique index kept it to one.
        if (e instanceof Error && /UNIQUE/i.test(`${e.message} ${(e.cause as Error | undefined)?.message ?? ""}`)) continue;
        throw e;
      }
      made += 1;
    }
  }
  return made;
}
