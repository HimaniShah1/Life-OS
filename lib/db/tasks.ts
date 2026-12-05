import type { D1Database } from "@cloudflare/workers-types";
import { planCarry } from "@/lib/domain/carry";
import { doneMinutes } from "@/lib/domain/capacity";
import { addDays } from "@/lib/domain/dates";
import type { Goal, GoalStatus } from "@/lib/domain/types";
import { logActivity } from "./activity";
import { assertUnlocked } from "./locks";
import { creditLateKeep } from "./keeps";
import { NotFoundError, ValidationError } from "./errors";
import { createGoal, getGoal, listGoals, updateGoal, type GoalPatch, type NewGoal } from "./goals";
import { awardXP } from "./xp";

const OPEN: GoalStatus[] = ["planned", "in_progress"];

/** Records what a status change means: history for the work, XP for a finished task. */
async function record(db: D1Database, before: Goal | null, after: Goal, day: string) {
  const was = before?.status;
  if (was === after.status) return;
  const base = { goalId: after.id, title: after.title, day };
  if (after.status === "completed") {
    await logActivity(db, { ...base, kind: "completed", minutes: after.estMinutes });
    await creditLateKeep(db, after.id, day);
  }
  else if (was === "completed") await logActivity(db, { ...base, kind: "reopened" });
  else if (after.status === "in_progress") await logActivity(db, { ...base, kind: "started" });
  else if (after.status === "dropped") await logActivity(db, { ...base, kind: "dropped", minutes: Math.max(0, after.estMinutes - doneMinutes(after)) });
  else if (after.status === "skipped") await logActivity(db, { ...base, kind: "skipped", minutes: after.estMinutes });
  await awardXP(db, after, day);
}

/** Creates a goal and records it if it arrives already finished. `day` is the client's local date. */
export async function createGoalTracked(db: D1Database, input: NewGoal, day: string): Promise<Goal> {
  const existed = input.clientOpId ? await db.prepare("SELECT 1 AS x FROM goals WHERE client_op_id = ?").bind(input.clientOpId).first() : null;
  const goal = await createGoal(db, input);
  if (!existed && goal.status === "completed") await record(db, null, goal, day);
  return goal;
}

/** Updates a goal and keeps history and XP in step with any status change. */
export async function updateGoalTracked(db: D1Database, id: number, patch: GoalPatch, day: string): Promise<Goal> {
  const before = await getGoal(db, id);
  const moves = before && ((patch.startDate !== undefined && patch.startDate !== before.startDate) || (patch.endDate !== undefined && patch.endDate !== before.endDate));
  if (moves) await assertUnlocked(db, id, "date");
  const after = await updateGoal(db, id, patch);
  await record(db, before, after, day);
  return after;
}

export const completeTask = (db: D1Database, id: number, day: string) => updateGoalTracked(db, id, { status: "completed" }, day);
export const startTask = (db: D1Database, id: number, day: string) => updateGoalTracked(db, id, { status: "in_progress" }, day);
export const reopenTask = (db: D1Database, id: number, day: string) => updateGoalTracked(db, id, { status: "planned" }, day);
export const skipTask = (db: D1Database, id: number, day: string) => updateGoalTracked(db, id, { status: "skipped" }, day);

/** Drops an open goal and every open goal under it. Nothing is deleted, so history stays. */
export async function dropTask(db: D1Database, id: number, day: string): Promise<Goal> {
  const all = await listGoals(db);
  const kids = new Map<number, Goal[]>();
  for (const g of all) if (g.parentId != null) kids.set(g.parentId, [...(kids.get(g.parentId) ?? []), g]);
  const walk = (g: Goal): Goal[] => [g, ...(kids.get(g.id) ?? []).flatMap(walk)];
  const root = all.find((g) => g.id === id);
  if (!root) throw new NotFoundError("goal not found");
  for (const g of walk(root).reverse()) {
    if (OPEN.includes(g.status)) await updateGoalTracked(db, g.id, { status: "dropped" }, day);
  }
  return (await getGoal(db, id))!;
}

/**
 * Carries only the time still owed into next week. Planned 90 and done 30 makes a 60 minute task next week.
 * Running it twice is safe: the next-week task has a fixed operation id and the old one is already closed.
 */
export async function carryTask(db: D1Database, id: number, day: string, nextWeekStart: string): Promise<{ closed: Goal; next: Goal | null }> {
  const goal = await getGoal(db, id);
  if (!goal) throw new NotFoundError("goal not found");
  if (goal.status === "carried_forward") {
    const next = await db.prepare("SELECT id FROM goals WHERE carried_from_id = ? ORDER BY id DESC LIMIT 1").bind(id).first<{ id: number }>();
    return { closed: goal, next: next ? await getGoal(db, next.id) : null };
  }
  if (!OPEN.includes(goal.status)) throw new ValidationError("only unfinished goals can be carried");
  await assertUnlocked(db, id, "carry");
  if (nextWeekStart <= goal.endDate) throw new ValidationError("a goal can only be carried to a later week");
  const plan = planCarry(goal, nextWeekStart);
  if (plan.remainingMinutes <= 0 && goal.estMinutes > 0) return { closed: await completeTask(db, id, day), next: null };
  const next = await createGoal(db, plan.createNext);
  const closed = await updateGoal(db, id, plan.closeThis);
  await logActivity(db, {
    kind: "carried", goalId: id, title: goal.title, minutes: plan.remainingMinutes, day,
    detail: `to week of ${nextWeekStart}`,
  });
  return { closed, next };
}

export { addDays };
