import { addDays, daysBetween } from "@/lib/domain/dates";
import { getModule } from "@/lib/modules";
import { LEVEL_SCALE } from "@/lib/modules/types";
import type { GeneratedPlan, PlanInput } from "./types";

const roundTo = (n: number, step: number) => Math.max(step, Math.round(n / step) * step);

/** Which levels the goal and its milestones sit on, from how far away the target is. */
export function levelsFor(startDate: string, targetDate: string): { goal: "year" | "month" | "week"; milestone: "month" | "week" | "day" } {
  const days = daysBetween(startDate, targetDate) + 1;
  if (days > 120) return { goal: "year", milestone: "month" };
  if (days > 28) return { goal: "month", milestone: "week" };
  return { goal: "week", milestone: "day" };
}

/**
 * The deterministic planner: module template + dates + level in, a plan out. Same input, same plan.
 * Milestones share the window by their weight, in order, and the last one lands on the target date.
 */
export function generatePlan(input: PlanInput, makeId: () => string = () => crypto.randomUUID()): GeneratedPlan {
  const mod = getModule(input.moduleKey);
  const scale = LEVEL_SCALE[input.level];
  const templates = mod.milestones.filter((m) => !(input.level === "experienced" && m.foundation));
  const total = Math.max(1, daysBetween(input.startDate, input.targetDate) + 1);
  const shareSum = templates.reduce((s, m) => s + m.share, 0) || 1;

  let used = 0;
  const milestones = templates.map((m, i) => {
    used += m.share;
    const last = i === templates.length - 1;
    const day = last ? total - 1 : Math.min(total - 1, Math.max(i, Math.round((used / shareSum) * total) - 1));
    return {
      id: makeId(),
      title: m.title,
      dueDate: addDays(input.startDate, day),
      estMinutes: roundTo(m.minutes * scale, 15),
    };
  });

  return {
    moduleKey: mod.key,
    strategy: mod.strategy(input),
    milestones,
    systems: mod.systems(input).map((s) => ({ id: makeId(), title: s.title, perWeek: s.perWeek, minutes: s.minutes, enabled: true })),
    doneWhen: mod.completionCriteria,
    metrics: mod.metrics,
  };
}
