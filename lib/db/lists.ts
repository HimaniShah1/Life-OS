import type { D1Database } from "@cloudflare/workers-types";
import { addDays, daysBetween, weekEnd, weekStart } from "@/lib/domain/dates";
import { parseList, type SolvedItem } from "@/lib/domain/lists";
import { NotFoundError, ValidationError } from "./errors";
import { createGoal, getGoal, listGoals } from "./goals";
import { updateGoalTracked } from "./tasks";

export interface StudyList { id: number; goalId: number | null; title: string; perWeek: number; startedOn: string; items: SolvedItem[] }
interface Row { id: number; goal_id: number | null; title: string; per_week: number; started_on: string }

const DEFAULT_PER_WEEK = 20;

async function load(db: D1Database, r: Row): Promise<StudyList> {
  const { results } = await db.prepare("SELECT topic, number, done_on FROM study_items WHERE list_id = ? ORDER BY position").bind(r.id).all<{ topic: string; number: number; done_on: string | null }>();
  return { id: r.id, goalId: r.goal_id, title: r.title, perWeek: r.per_week, startedOn: r.started_on, items: results.map((i) => ({ topic: i.topic, number: i.number, doneOn: i.done_on })) };
}

/** The list behind a goal: the longer goal it serves, or one of its weekly goals. */
export async function listFor(db: D1Database, goalId: number): Promise<StudyList | null> {
  const r = await db
    .prepare("SELECT * FROM study_lists WHERE goal_id = ?1 OR id IN (SELECT list_id FROM study_weeks WHERE goal_id = ?1) ORDER BY id LIMIT 1")
    .bind(goalId)
    .first<Row>();
  return r ? load(db, r) : null;
}

/** Each list that has a weekly goal for the week `today` is in. */
export async function listsThisWeek(db: D1Database, today: string): Promise<(StudyList & { weekGoalId: number })[]> {
  const { results } = await db
    .prepare("SELECT l.*, w.goal_id AS week_goal FROM study_lists l JOIN study_weeks w ON w.list_id = l.id WHERE w.week_start = ? AND w.goal_id IS NOT NULL ORDER BY l.id")
    .bind(weekStart(today))
    .all<Row & { week_goal: number }>();
  return Promise.all(results.map(async (r) => ({ ...(await load(db, r)), weekGoalId: r.week_goal })));
}

async function solvedIn(db: D1Database, listId: number, from: string): Promise<number> {
  const r = await db.prepare("SELECT COUNT(*) AS n FROM study_items WHERE list_id = ? AND done_on >= ? AND done_on <= ?").bind(listId, from, addDays(from, 6)).first<{ n: number }>();
  return r?.n ?? 0;
}

/** Saves a pasted list. Pasting again replaces the problems and keeps what is already solved. */
export async function saveList(db: D1Database, input: { goalId: number; text: string; perWeek?: number }, today: string): Promise<{ id: number; count: number }> {
  const goal = await getGoal(db, input.goalId);
  if (!goal) throw new NotFoundError("goal not found");
  if (goal.horizon === "day") throw new ValidationError("Add the list to a weekly or longer goal.");
  const items = parseList(input.text);
  if (!items.length) throw new ValidationError('No problems found. Use lines like "Two Pointers: 11, 15, 16".');

  const had = await listFor(db, goal.id);
  const isWeek = goal.horizon === "week";
  const perWeek = input.perWeek ?? had?.perWeek ?? (isWeek && goal.target > 1 ? Math.round(goal.target) : DEFAULT_PER_WEEK);
  let id = had?.id;
  if (id == null) {
    const r = await db
      .prepare("INSERT INTO study_lists (goal_id, title, per_week, started_on) VALUES (?,?,?,?) RETURNING id")
      .bind(isWeek ? goal.parentId : goal.id, isWeek ? goal.title : "Practice problems", perWeek, today)
      .first<{ id: number }>();
    id = r!.id;
  }
  const solved = new Map((had?.items ?? []).map((i) => [i.number, i.doneOn]));
  await db.batch([
    db.prepare("UPDATE study_lists SET per_week = ? WHERE id = ?").bind(perWeek, id),
    db.prepare("DELETE FROM study_items WHERE list_id = ?").bind(id),
    ...items.map((i, n) => db.prepare("INSERT INTO study_items (list_id, number, topic, position, done_on) VALUES (?,?,?,?,?)").bind(id, i.number, i.topic, n, solved.get(i.number) ?? null)),
  ]);

  if (isWeek) {
    const ws = weekStart(goal.startDate);
    await db.prepare("INSERT OR REPLACE INTO study_weeks (list_id, week_start, goal_id) VALUES (?,?,?)").bind(id, ws, goal.id).run();
    await db.prepare("DELETE FROM day_starts WHERE goal_id = ?").bind(goal.id).run(); // today's number is worked out again from the list
    await updateGoalTracked(db, goal.id, { target: Math.min(perWeek, items.length), unit: "problems", current: await solvedIn(db, id, ws) }, today);
  } else {
    await ensureListWeeks(db, today);
  }
  return { id, count: items.length };
}

/** Makes each list's weekly goal when it is missing: this week's, and next week's on the last two days. */
export async function ensureListWeeks(db: D1Database, today: string): Promise<void> {
  const { results: lists } = await db.prepare("SELECT * FROM study_lists").all<Row>();
  if (!lists.length) return;
  const weeks = [weekStart(today)];
  if (daysBetween(today, weekEnd(today)) <= 1) weeks.push(addDays(weekStart(today), 7));

  for (const list of lists) {
    for (const ws of weeks) {
      if (await db.prepare("SELECT 1 AS x FROM study_weeks WHERE list_id = ? AND week_start = ?").bind(list.id, ws).first()) continue;
      const left = await db.prepare("SELECT COUNT(*) AS n FROM study_items WHERE list_id = ? AND done_on IS NULL").bind(list.id).first<{ n: number }>();
      if (!left?.n) continue;
      const goals = await listGoals(db);
      const made = await db.prepare("SELECT goal_id FROM study_weeks WHERE list_id = ? AND goal_id IS NOT NULL ORDER BY week_start DESC").bind(list.id).all<{ goal_id: number }>();
      const ids = new Set(made.results.map((m) => m.goal_id));
      const previous = goals.find((g) => g.id === made.results[0]?.goal_id);
      const target = Math.min(list.per_week, left.n);
      // A weekly goal she carried forward is this week's goal already.
      const carried = goals.find((g) => g.horizon === "week" && g.startDate === ws && g.carriedFromId != null && ids.has(g.carriedFromId));
      const parent = goals.find((g) => g.id === list.goal_id && (g.horizon === "year" || g.horizon === "month") && g.endDate >= ws);
      const goal = carried ?? await createGoal(db, {
        horizon: "week", title: previous?.title ?? list.title, parentId: parent?.id ?? null,
        lifeAreaId: previous?.lifeAreaId ?? parent?.lifeAreaId ?? null,
        startDate: ws, endDate: addDays(ws, 6), target, unit: "problems", clientOpId: `list:${list.id}:${ws}`,
      });
      await db.prepare("INSERT OR IGNORE INTO study_weeks (list_id, week_start, goal_id) VALUES (?,?,?)").bind(list.id, ws, goal.id).run();
    }
  }
}

/** Ticks or unticks one problem and moves this week's goal to match. */
export async function setSolved(db: D1Database, listId: number, number: number, done: boolean, today: string): Promise<void> {
  const res = await db
    .prepare("UPDATE study_items SET done_on = CASE WHEN ?1 = 1 THEN COALESCE(done_on, ?2) ELSE NULL END WHERE list_id = ?3 AND number = ?4")
    .bind(done ? 1 : 0, today, listId, number)
    .run();
  if (!res.meta.changes) throw new NotFoundError("problem not found");
  const ws = weekStart(today);
  const week = await db.prepare("SELECT goal_id FROM study_weeks WHERE list_id = ? AND week_start = ?").bind(listId, ws).first<{ goal_id: number | null }>();
  if (week?.goal_id != null) await updateGoalTracked(db, week.goal_id, { current: await solvedIn(db, listId, ws) }, today);
}

export async function removeList(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM study_lists WHERE id = ?").bind(id).run();
}
