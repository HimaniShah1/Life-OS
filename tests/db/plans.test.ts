import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { deleteGoal, listGoals } from "@/lib/db/goals";
import { acceptPlan, addSystem, commitments, getPlan, updateSystem, type AcceptInput } from "@/lib/db/plans";
import { listRules } from "@/lib/db/recurrence";
import { buildTree } from "@/lib/domain/progress";
import { completeTask } from "@/lib/db/tasks";
import { generatePlan } from "@/lib/planning/generate";

const db = (env as unknown as { DB: D1Database }).DB;
const TODAY = "2026-11-23";

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM recurrence_rules").run();
});

function input(over: Partial<AcceptInput> = {}): AcceptInput {
  const plan = generatePlan({ title: "Speak", moduleKey: "social", startDate: TODAY, targetDate: "2027-05-23", level: "some", context: "", constraints: "", budgetMinutes: null });
  return {
    title: "Get invited to speak at a tech conference", moduleKey: "social", lifeAreaId: null, level: "some", context: "", constraints: "",
    startDate: TODAY, targetDate: "2027-05-23", strategy: plan.strategy, doneWhen: plan.doneWhen, metrics: plan.metrics,
    milestones: plan.milestones, systems: plan.systems, ...over,
  };
}

describe("acceptPlan", () => {
  it("creates the goal, milestones as child goals, the strategy and real recurring tasks", async () => {
    const { goalId } = await acceptPlan(db, input(), TODAY);
    const goals = await listGoals(db);
    const goal = goals.find((g) => g.id === goalId)!;
    expect(goal.horizon).toBe("year");
    const milestones = goals.filter((g) => g.parentId === goalId && g.recurrenceId == null);
    expect(milestones.length).toBe(6);
    expect(milestones.every((m) => m.horizon === "month" && m.estMinutes > 0)).toBe(true);
    const plan = await getPlan(db, goalId);
    expect(plan?.strategy.length).toBeGreaterThan(0);
    expect(plan?.systems.length).toBe(4);
    const tasks = goals.filter((g) => g.recurrenceId != null);
    expect(tasks.length).toBeGreaterThan(0);
    expect(tasks.every((t) => t.parentId === goalId && t.horizon === "day")).toBe(true);
  });

  it("is applied once when the same op is sent twice", async () => {
    const a = await acceptPlan(db, input({ clientOpId: "op-1" }), TODAY);
    const b = await acceptPlan(db, input({ clientOpId: "op-1" }), TODAY);
    expect(b.goalId).toBe(a.goalId);
    expect((await listGoals(db)).filter((g) => g.horizon === "year")).toHaveLength(1);
  });

  it("edits made before accepting are what is saved: removed, renamed and disabled", async () => {
    const base = input();
    const { goalId } = await acceptPlan(db, input({
      milestones: [{ ...base.milestones[1], title: "My own milestone" }],
      systems: base.systems.map((s, i) => ({ ...s, enabled: i === 0 })),
    }), TODAY);
    const goals = await listGoals(db);
    expect(goals.filter((g) => g.parentId === goalId && g.recurrenceId == null).map((g) => g.title)).toEqual(["My own milestone"]);
    expect((await listRules(db)).filter((r) => r.active)).toHaveLength(1);
  });

  it("habit tasks do not dilute milestone progress", async () => {
    const { goalId } = await acceptPlan(db, input(), TODAY);
    const before = buildTree(await listGoals(db)).find((n) => n.id === goalId)!.progress;
    const task = (await listGoals(db)).find((g) => g.recurrenceId != null)!;
    await completeTask(db, task.id, TODAY);
    expect(buildTree(await listGoals(db)).find((n) => n.id === goalId)!.progress).toBe(before);
    const milestone = (await listGoals(db)).find((g) => g.parentId === goalId && g.recurrenceId == null)!;
    await completeTask(db, milestone.id, TODAY);
    expect(buildTree(await listGoals(db)).find((n) => n.id === goalId)!.progress).toBeGreaterThan(before);
  });

  it("rejects a target before the start", async () => {
    await expect(acceptPlan(db, input({ targetDate: "2026-01-01" }), TODAY)).rejects.toThrow();
  });
});

describe("recurring systems", () => {
  it("changing sessions a week replaces the rule and its untouched future tasks", async () => {
    const { goalId } = await acceptPlan(db, input(), TODAY);
    const plan = (await getPlan(db, goalId))!;
    const post = plan.systems[0];
    // Today's task may already be in use, so only the days after it are replaced.
    const countFor = async () => (await listGoals(db)).filter((g) => g.title === post.title && g.startDate > TODAY).length;
    const before = await countFor();
    await updateSystem(db, post.id, { perWeek: 1 }, TODAY);
    expect(await countFor()).toBeLessThan(before);
    await updateSystem(db, post.id, { enabled: false }, TODAY);
    expect(await countFor()).toBe(0);
    expect((await getPlan(db, goalId))!.systems[0].enabled).toBe(false);
  });

  it("a user can add their own system", async () => {
    const { goalId } = await acceptPlan(db, input({ systems: [] }), TODAY);
    await addSystem(db, goalId, { title: "Write in public", perWeek: 2, minutes: 30 }, TODAY);
    expect((await getPlan(db, goalId))!.systems.map((s) => s.title)).toEqual(["Write in public"]);
    expect((await commitments(db)).find((c) => c.title === "Write in public")?.weeklyMinutes).toBe(60);
  });

  it("deleting the goal stops its rules, so no orphan tasks appear", async () => {
    const { goalId } = await acceptPlan(db, input(), TODAY);
    await deleteGoal(db, goalId);
    expect((await listRules(db)).filter((r) => r.active)).toHaveLength(0);
  });
});
