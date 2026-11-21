import type { D1Database } from "@cloudflare/workers-types";
import { addDays, isDateString } from "@/lib/domain/dates";
import { levelsFor } from "@/lib/planning/generate";
import { ruleWeeklyMinutes, type Commitment } from "@/lib/planning/fit";
import { spreadWeekdays } from "@/lib/planning/schedule";
import type { Level, PlanMilestone, PlanSystem, StrategyStep } from "@/lib/planning/types";
import { getModule } from "@/lib/modules";
import { NotFoundError, ValidationError } from "./errors";
import { createGoal } from "./goals";
import { createRule, endRule, generateInstances, listRules } from "./recurrence";

export interface AcceptInput {
  title: string;
  moduleKey: string;
  lifeAreaId: number | null;
  level: Level;
  context: string;
  constraints: string;
  startDate: string;
  targetDate: string;
  strategy: StrategyStep[];
  doneWhen: string[];
  metrics: string[];
  milestones: Pick<PlanMilestone, "title" | "dueDate" | "estMinutes">[];
  systems: Pick<PlanSystem, "title" | "perWeek" | "minutes" | "enabled">[];
  clientOpId?: string;
}

/** What the week already carries from recurring rules, for the capacity check. */
export async function commitments(db: D1Database): Promise<Commitment[]> {
  return (await listRules(db)).filter((r) => r.active).map((r) => ({ title: r.title, weeklyMinutes: ruleWeeklyMinutes(r) })).filter((c) => c.weeklyMinutes > 0);
}

async function startSystemRule(db: D1Database, goal: { id: number; lifeAreaId: number | null; startDate: string; endDate: string }, s: { title: string; perWeek: number; minutes: number }, today: string) {
  const { frequency, weekdays } = spreadWeekdays(s.perWeek);
  const from = goal.startDate < today ? today : goal.startDate;
  const rule = await createRule(db, { title: s.title, lifeAreaId: goal.lifeAreaId, parentId: goal.id, estMinutes: s.minutes, frequency, weekdays, startDate: from, endDate: goal.endDate });
  return rule.id;
}

/**
 * Turns an accepted plan into real rows: the goal, its milestones as child goals, its strategy, and one
 * recurrence rule per enabled system. Sending the same clientOpId twice returns the first goal.
 */
export async function acceptPlan(db: D1Database, input: AcceptInput, today: string): Promise<{ goalId: number }> {
  if (input.clientOpId) {
    const prior = await db.prepare("SELECT id FROM goals WHERE client_op_id = ?").bind(input.clientOpId).first<{ id: number }>();
    if (prior) return { goalId: prior.id };
  }
  if (!input.title.trim()) throw new ValidationError("title is required");
  if (!isDateString(input.startDate) || !isDateString(input.targetDate) || input.targetDate < input.startDate) throw new ValidationError("target date must be on or after the start date");
  const mod = getModule(input.moduleKey);
  const lv = levelsFor(input.startDate, input.targetDate);

  const goal = await createGoal(db, {
    horizon: lv.goal, title: input.title.trim(), description: input.context, lifeAreaId: input.lifeAreaId,
    startDate: input.startDate, endDate: input.targetDate, clientOpId: input.clientOpId,
  });
  await db
    .prepare("INSERT INTO goal_plans (goal_id, module_key, level, context, constraints, strategy, done_when, metrics) VALUES (?,?,?,?,?,?,?,?)")
    .bind(goal.id, mod.key, input.level, input.context, input.constraints, JSON.stringify(input.strategy), JSON.stringify(input.doneWhen), JSON.stringify(input.metrics))
    .run();

  let prev = input.startDate;
  for (const [i, m] of [...input.milestones].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).entries()) {
    const end = m.dueDate < input.startDate ? input.startDate : m.dueDate > input.targetDate ? input.targetDate : m.dueDate;
    const start = prev > end ? end : prev;
    await createGoal(db, { parentId: goal.id, horizon: lv.milestone, title: m.title, lifeAreaId: input.lifeAreaId, startDate: start, endDate: end, estMinutes: m.estMinutes, sortOrder: i + 1 });
    prev = addDays(end, 1) > input.targetDate ? input.targetDate : addDays(end, 1);
  }

  for (const [i, s] of input.systems.entries()) {
    const ruleId = s.enabled ? await startSystemRule(db, goal, s, today) : null;
    await db
      .prepare("INSERT INTO plan_systems (goal_id, title, per_week, minutes, enabled, recurrence_id, sort_order) VALUES (?,?,?,?,?,?,?)")
      .bind(goal.id, s.title, s.perWeek, s.minutes, s.enabled ? 1 : 0, ruleId, i + 1)
      .run();
  }
  await generateInstances(db, today);
  return { goalId: goal.id };
}

export interface StoredPlan {
  moduleKey: string;
  level: Level;
  context: string;
  strategy: StrategyStep[];
  doneWhen: string[];
  metrics: string[];
  systems: { id: number; title: string; perWeek: number; minutes: number; enabled: boolean }[];
}

const parse = <T>(s: string, fallback: T): T => {
  try { return JSON.parse(s) as T; } catch { return fallback; }
};

export async function getPlan(db: D1Database, goalId: number): Promise<StoredPlan | null> {
  const p = await db.prepare("SELECT * FROM goal_plans WHERE goal_id = ?").bind(goalId).first<{ module_key: string; level: Level; context: string; strategy: string; done_when: string; metrics: string }>();
  if (!p) return null;
  const { results } = await db.prepare("SELECT id, title, per_week, minutes, enabled FROM plan_systems WHERE goal_id = ? ORDER BY sort_order, id").bind(goalId).all<{ id: number; title: string; per_week: number; minutes: number; enabled: number }>();
  return {
    moduleKey: p.module_key, level: p.level, context: p.context,
    strategy: parse<StrategyStep[]>(p.strategy, []), doneWhen: parse<string[]>(p.done_when, []), metrics: parse<string[]>(p.metrics, []),
    systems: results.map((r) => ({ id: r.id, title: r.title, perWeek: r.per_week, minutes: r.minutes, enabled: r.enabled === 1 })),
  };
}

export type SystemPatch = Partial<{ title: string; perWeek: number; minutes: number; enabled: boolean }>;

/** Changes a recurring system. The old rule ends (untouched future tasks go), and a new one starts if it is enabled. */
export async function updateSystem(db: D1Database, id: number, patch: SystemPatch, today: string): Promise<void> {
  const row = await db.prepare("SELECT s.*, g.life_area_id AS area, g.start_date AS gs, g.end_date AS ge FROM plan_systems s JOIN goals g ON g.id = s.goal_id WHERE s.id = ?")
    .bind(id).first<{ id: number; goal_id: number; title: string; per_week: number; minutes: number; enabled: number; recurrence_id: number | null; area: number | null; gs: string; ge: string }>();
  if (!row) throw new NotFoundError("system not found");
  const next = {
    title: patch.title?.trim() || row.title,
    perWeek: patch.perWeek ?? row.per_week,
    minutes: patch.minutes ?? row.minutes,
    enabled: patch.enabled ?? row.enabled === 1,
  };
  if (!Number.isInteger(next.perWeek) || next.perWeek < 1 || next.perWeek > 7) throw new ValidationError("sessions a week must be 1 to 7");
  if (!Number.isInteger(next.minutes) || next.minutes < 0) throw new ValidationError("minutes must be a whole number, 0 or more");
  if (row.recurrence_id != null) await endRule(db, row.recurrence_id, today);
  const ruleId = next.enabled ? await startSystemRule(db, { id: row.goal_id, lifeAreaId: row.area, startDate: row.gs, endDate: row.ge }, next, today) : null;
  await db.prepare("UPDATE plan_systems SET title = ?, per_week = ?, minutes = ?, enabled = ?, recurrence_id = ? WHERE id = ?")
    .bind(next.title, next.perWeek, next.minutes, next.enabled ? 1 : 0, ruleId, id).run();
  await generateInstances(db, today);
}

export async function addSystem(db: D1Database, goalId: number, s: { title: string; perWeek: number; minutes: number }, today: string): Promise<void> {
  const g = await db.prepare("SELECT id, life_area_id, start_date, end_date FROM goals WHERE id = ?").bind(goalId).first<{ id: number; life_area_id: number | null; start_date: string; end_date: string }>();
  if (!g) throw new NotFoundError("goal not found");
  if (!s.title.trim()) throw new ValidationError("title is required");
  const ruleId = await startSystemRule(db, { id: g.id, lifeAreaId: g.life_area_id, startDate: g.start_date, endDate: g.end_date }, s, today);
  await db.prepare("INSERT INTO plan_systems (goal_id, title, per_week, minutes, enabled, recurrence_id, sort_order) VALUES (?,?,?,?,1,?,(SELECT COALESCE(MAX(sort_order),0)+1 FROM plan_systems WHERE goal_id = ?))")
    .bind(goalId, s.title.trim(), s.perWeek, s.minutes, ruleId, goalId).run();
  await generateInstances(db, today);
}
