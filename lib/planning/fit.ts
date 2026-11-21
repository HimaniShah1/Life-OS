import { daysBetween } from "@/lib/domain/dates";
import { formatDuration } from "@/lib/domain/format";
import type { PlanMilestone, PlanSystem } from "./types";

export interface Commitment { title: string; weeklyMinutes: number }

export interface Fit {
  systemsWeekly: number;
  milestonesWeekly: number;
  planWeekly: number;
  existingWeekly: number;
  capacity: number;
  /** What is left for this plan after what is already committed (and the goal's own budget, if given). */
  available: number;
  over: number;
  ok: boolean;
  suggestions: string[];
}

export const systemWeekly = (s: Pick<PlanSystem, "perWeek" | "minutes" | "enabled">) => (s.enabled ? s.perWeek * s.minutes : 0);

/** Minutes a week a rule takes, for its frequency. Monthly rules count as a quarter of a session a week. */
export function ruleWeeklyMinutes(r: { frequency: "daily" | "weekdays" | "weekly" | "monthly"; weekdays: number[]; estMinutes: number }): number {
  const per = r.frequency === "daily" ? 7 : r.frequency === "weekdays" ? r.weekdays.length : r.frequency === "weekly" ? 1 : 0.25;
  return Math.round(per * r.estMinutes);
}

/**
 * Does the plan fit the week? Milestone effort is spread evenly over the weeks to the target.
 * If it does not fit, say so with the numbers and give concrete ways out. Never a silent impossible plan.
 */
export function fitPlan(args: {
  systems: PlanSystem[];
  milestones: PlanMilestone[];
  startDate: string;
  targetDate: string;
  existing: Commitment[];
  capacityMinutes: number;
  budgetMinutes: number | null;
}): Fit {
  const weeks = Math.max(1, Math.ceil((daysBetween(args.startDate, args.targetDate) + 1) / 7));
  const systemsWeekly = args.systems.reduce((s, x) => s + systemWeekly(x), 0);
  const milestoneTotal = args.milestones.reduce((s, m) => s + m.estMinutes, 0);
  const milestonesWeekly = Math.round(milestoneTotal / weeks);
  const planWeekly = systemsWeekly + milestonesWeekly;
  const existingWeekly = args.existing.reduce((s, c) => s + c.weeklyMinutes, 0);
  const room = Math.max(0, args.capacityMinutes - existingWeekly);
  const available = args.budgetMinutes != null ? Math.min(room, args.budgetMinutes) : room;
  const over = Math.max(0, planWeekly - available);

  const suggestions: string[] = [];
  if (over > 0) {
    const biggest = [...args.systems].filter((s) => s.enabled).sort((a, b) => systemWeekly(b) - systemWeekly(a))[0];
    if (biggest) {
      const cut = Math.min(biggest.perWeek - 1, Math.ceil(over / Math.max(1, biggest.minutes)));
      if (cut > 0) suggestions.push(`Do "${biggest.title}" ${biggest.perWeek - cut} a week instead of ${biggest.perWeek}. That saves ${formatDuration(cut * biggest.minutes)}.`);
    }
    const spare = available - systemsWeekly;
    if (milestoneTotal > 0 && spare > 0) {
      const needed = Math.ceil(milestoneTotal / spare);
      if (needed > weeks) suggestions.push(`Move the target date out by ${needed - weeks} ${needed - weeks === 1 ? "week" : "weeks"}. The milestone work then fits.`);
    } else if (milestoneTotal > 0) {
      suggestions.push("The recurring work alone fills your time. Cut a system before moving dates.");
    }
    const heaviest = [...args.existing].sort((a, b) => b.weeklyMinutes - a.weeklyMinutes)[0];
    if (heaviest && heaviest.weeklyMinutes >= over) suggestions.push(`Pause "${heaviest.title}" (${formatDuration(heaviest.weeklyMinutes)} a week) while this goal is the focus.`);
    suggestions.push("Or raise your weekly capacity in Settings if you really have the hours.");
  }
  return { systemsWeekly, milestonesWeekly, planWeekly, existingWeekly, capacity: args.capacityMinutes, available, over, ok: over === 0, suggestions };
}

/** The sentence shown above the plan. */
export function fitMessage(f: Fit): string {
  if (f.ok) return `This plan needs about ${formatDuration(f.planWeekly)} a week. You have ${formatDuration(f.available)} free.`;
  return `Your plan requires ${formatDuration(f.planWeekly + f.existingWeekly)} a week, but your capacity is ${formatDuration(f.capacity)}.`;
}
