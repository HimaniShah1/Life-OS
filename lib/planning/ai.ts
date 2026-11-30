import { addDays, daysBetween } from "@/lib/domain/dates";
import { getModule } from "@/lib/modules";
import type { GeneratedPlan, PlanInput } from "./types";

export const MAX_QUESTIONS = 5;
/** No plan may ask for more than this a week unless the person set a budget. A guard against absurd model output. */
export const DEFAULT_WEEKLY_CAP_MINUTES = 420;
const MAX_WEEKS = 104;
const CHECK_MINUTES = 10;

export const CLARIFY_SCHEMA = {
  type: "object",
  properties: { questions: { type: "array", items: { type: "string" } } },
  required: ["questions"],
} as const;

/** The model describes a progression in weeks and one weekly routine. Dates, totals and ids are computed in code. */
export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    note: { type: "string" },
    sessionTitle: { type: "string" },
    sessionsPerWeek: { type: "integer" },
    minutesPerSession: { type: "integer" },
    stages: { type: "array", items: { type: "object", properties: { title: { type: "string" }, weeks: { type: "integer" }, test: { type: "string" } }, required: ["title", "weeks", "test"] } },
    strategy: { type: "array", items: { type: "object", properties: { title: { type: "string" }, detail: { type: "string" } }, required: ["title", "detail"] } },
    doneWhen: { type: "array", items: { type: "string" } },
    metrics: { type: "array", items: { type: "string" } },
  },
  required: ["note", "sessionTitle", "sessionsPerWeek", "minutesPerSession", "stages", "strategy", "doneWhen", "metrics"],
} as const;

const STYLE = "Plain words. No hype, no emoji.";

export const clarifySystem = () =>
  `You help someone plan a personal goal. Decide what you must know before planning it well, such as where they are now, how much time they have, injuries or other limits. Ask only what would change the plan and is NOT already stated in the context. Never ask for something the context already answers. Prefer 1 to 3 questions, at most ${MAX_QUESTIONS}, each answerable in a sentence or a number. Skip generic questions (weight, height, equipment) unless the goal depends on them. If the goal and context already say enough, return an empty list. ${STYLE}`;

export const clarifyUser = (i: PlanInput) =>
  `Goal: ${i.title}\nThey asked for it by ${i.targetDate} (starting ${i.startDate}).\nContext so far: ${i.context || "none"}\nTime budget: ${i.budgetMinutes ? `${Math.round(i.budgetMinutes / 60)} hours a week` : "not given"}`;

export const planSystem = () =>
  `You plan how one person gets from where they are now to a goal, and you decide how long that realistically takes.
Return:
- stages: 3 to 7 progressive steps from their CURRENT ability to the goal. Each has a title, a number of weeks (whole, 1 or more) and a test, a concrete result that shows they passed it. Use easier versions of the skill first when they cannot do it yet. The last stage is the goal itself.
- sessionTitle, sessionsPerWeek, minutesPerSession: the ONE weekly routine that does the work. Make it small and sustainable: a skill or rep goal (pushups, a pose, a phrase) needs 3 to 4 sessions of 10 to 25 minutes a week, never hours. Only endurance, study or big creative projects need longer, and never more than 7 hours a week in total.
- note: one sentence on what you assumed about where they are starting from. Do not mention dates or whether their date is realistic; the app works that out from your weeks.
- strategy: at most 3 short steps. doneWhen: 1 or 2 short lines. metrics: at most 3.
Pace: be realistic, not cautious. Do not pad. Real progress with a small routine looks like this: going from 5 half pushups to 10 full pushups takes about 6 to 8 weeks; running 5 km from nothing takes 8 to 9 weeks; a short skill target takes 4 to 10 weeks. Each stage of a skill goal is usually 1 to 3 weeks. Only large goals (a career move, a big body change, fluency in a language) run past 6 months. The person's own deadline is a hint of what they believe is doable: if it is plausible, aim near it rather than doubling it. ${STYLE}`;

export function planUser(i: PlanInput): string {
  const mod = getModule(i.moduleKey);
  return `Goal: ${i.title}\nArea: ${mod.name}. Level: ${i.level}.\nWhat the person told us: ${i.context || "nothing yet"}\nThey asked for it by ${i.targetDate} (starting ${i.startDate}, ${daysBetween(i.startDate, i.targetDate) + 1} days).\nTime budget: ${i.budgetMinutes ? `${Math.round(i.budgetMinutes / 60)} hours a week` : "not given"}`;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const int = (v: unknown, lo: number, hi: number, dflt: number) => {
  const n = typeof v === "number" ? Math.round(v) : NaN;
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

export function parseQuestions(data: unknown): string[] {
  const raw = (data as { questions?: unknown })?.questions;
  if (!Array.isArray(raw)) return [];
  return raw.map((q) => str(q, 200)).filter(Boolean).slice(0, MAX_QUESTIONS);
}

/**
 * Turns the model's progression into a plan the app can run. The model gives weeks and one routine; this computes the
 * dates, the estimated finish and the weekly time, and clamps everything. Throws if the plan is unusable.
 */
export function parsePlan(data: unknown, input: PlanInput, makeId: () => string = () => crypto.randomUUID()): GeneratedPlan & { note: string } {
  const o = (data ?? {}) as Record<string, unknown>;
  const arr = (k: string) => (Array.isArray(o[k]) ? (o[k] as Record<string, unknown>[]) : []);

  const stages = arr("stages")
    .map((s) => ({ title: str(s?.title, 160), weeks: int(s?.weeks, 1, 26, 2), test: str(s?.test, 160) }))
    .filter((s) => s.title)
    .slice(0, 8);
  if (stages.length < 2) throw new Error("plan too thin");

  // Weekly routine, held to the person's budget (or a sane cap) however the model sized it.
  const cap = input.budgetMinutes && input.budgetMinutes > 0 ? input.budgetMinutes : DEFAULT_WEEKLY_CAP_MINUTES;
  const perWeek = int(o.sessionsPerWeek, 1, 7, 3);
  const minutes = Math.max(5, Math.min(int(o.minutesPerSession, 5, 180, 20), Math.floor(cap / perWeek)));

  let weeks = 0;
  const milestones = stages.map((s) => {
    weeks += s.weeks;
    return {
      id: makeId(),
      title: s.test ? `${s.title}: ${s.test}` : s.title,
      dueDate: addDays(input.startDate, Math.min(MAX_WEEKS, weeks) * 7 - 1),
      estMinutes: CHECK_MINUTES, // a check-in. The work itself is the weekly routine, so it is never counted twice.
    };
  });
  const totalWeeks = Math.min(MAX_WEEKS, weeks);

  const list = (k: string, max: number) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map((x) => str(x, 300)).filter(Boolean).slice(0, max) : []);
  const strategy = arr("strategy").map((s) => ({ title: str(s?.title, 200), detail: str(s?.detail, 500) })).filter((s) => s.title).slice(0, 3);

  return {
    moduleKey: getModule(input.moduleKey).key,
    strategy,
    milestones,
    systems: [{ id: makeId(), title: str(o.sessionTitle, 120) || "Practice session", perWeek, minutes, enabled: true }],
    doneWhen: list("doneWhen", 2),
    metrics: list("metrics", 3),
    note: str(o.note, 500),
    weeks: totalWeeks,
    suggestedTargetDate: addDays(input.startDate, totalWeeks * 7 - 1),
  };
}

/** Whether the date the person asked for is realistic against the planner's estimate, worked out here so it never disagrees with the numbers. */
export function dateVerdict(startDate: string, askedTarget: string, estimateWeeks: number): { kind: "sooner" | "fine" | "later"; weeks: number } {
  const askedWeeks = Math.max(1, Math.round((daysBetween(startDate, askedTarget) + 1) / 7));
  if (askedWeeks < estimateWeeks * 0.8) return { kind: "sooner", weeks: estimateWeeks - askedWeeks };
  if (askedWeeks > estimateWeeks * 1.5) return { kind: "later", weeks: askedWeeks - estimateWeeks };
  return { kind: "fine", weeks: 0 };
}

/** Stretches or squeezes the milestone dates to a different finish date, keeping their order and proportions. */
export function rescalePlan<P extends Pick<GeneratedPlan, "milestones">>(plan: P, startDate: string, fromTarget: string, toTarget: string): P {
  const from = Math.max(1, daysBetween(startDate, fromTarget) + 1);
  const to = Math.max(1, daysBetween(startDate, toTarget) + 1);
  return {
    ...plan,
    milestones: plan.milestones.map((m) => {
      const off = daysBetween(startDate, m.dueDate) + 1;
      return { ...m, dueDate: addDays(startDate, Math.min(to, Math.max(1, Math.round((off / from) * to))) - 1) };
    }),
  };
}
