import { addDays, daysBetween } from "@/lib/domain/dates";
import { getModule } from "@/lib/modules";
import type { GeneratedPlan, PlanInput } from "./types";

export const MAX_QUESTIONS = 5;

export const CLARIFY_SCHEMA = {
  type: "object",
  properties: { questions: { type: "array", items: { type: "string" } } },
  required: ["questions"],
} as const;

export const PLAN_SCHEMA = {
  type: "object",
  properties: {
    note: { type: "string" },
    strategy: { type: "array", items: { type: "object", properties: { title: { type: "string" }, detail: { type: "string" } }, required: ["title", "detail"] } },
    milestones: { type: "array", items: { type: "object", properties: { title: { type: "string" }, dayOffset: { type: "integer" }, estMinutes: { type: "integer" } }, required: ["title", "dayOffset", "estMinutes"] } },
    systems: { type: "array", items: { type: "object", properties: { title: { type: "string" }, perWeek: { type: "integer" }, minutes: { type: "integer" } }, required: ["title", "perWeek", "minutes"] } },
    doneWhen: { type: "array", items: { type: "string" } },
    metrics: { type: "array", items: { type: "string" } },
  },
  required: ["strategy", "milestones", "systems", "doneWhen", "metrics"],
} as const;

const STYLE = "Plain words. No hype, no emoji. Be honest: if the target is unrealistic in the time given, say so in the note and plan for the most the person can safely do.";

export const clarifySystem = () =>
  `You help someone plan a personal goal. Decide what you must know before planning it well, such as where they are now, how much time they have, injuries or other limits. Ask only what would change the plan and is NOT already stated in the context. Never ask for something the context already answers. Prefer 1 to 3 questions, at most ${MAX_QUESTIONS}, each answerable in a sentence or a number. Skip generic questions (weight, height, equipment) unless the goal depends on them. If the goal and context already say enough, return an empty list. ${STYLE}`;

export const clarifyUser = (i: PlanInput) =>
  `Goal: ${i.title}\nFrom ${i.startDate} to ${i.targetDate}.\nContext so far: ${i.context || "none"}\nTime budget: ${i.budgetMinutes ? `${Math.round(i.budgetMinutes / 60)} hours a week` : "not given"}`;

export const planSystem = () =>
  `You build a plan for a personal goal. Return: a one-line honest note (feasibility, and what you assumed); 3 to 6 strategy steps; 4 to 10 milestones in order, each with dayOffset (whole days after the start date, 0 up to the last day), and estMinutes of total effort; 1 to 4 weekly routines (perWeek 1 to 7, minutes each); what "done" means; what to measure. Milestones must be concrete and checkable, with numbers where the goal has them (a weight, a rep count, a pace). The LAST milestone must be the goal itself, due on the final day. Start from the person's real starting point and build in steps they can actually make, including easier variations of the skill when they cannot do it yet. Weekly routines must be the practice itself (for example 'Pushup practice'), not a generic gym split. ${STYLE}`;

export function planUser(i: PlanInput): string {
  const mod = getModule(i.moduleKey);
  const days = daysBetween(i.startDate, i.targetDate) + 1;
  return `Goal: ${i.title}\nArea: ${mod.name}\nStart ${i.startDate}, target ${i.targetDate} (${days} days). Level: ${i.level}.\nWhat the person told us: ${i.context || "nothing yet"}\nTime budget: ${i.budgetMinutes ? `${Math.round(i.budgetMinutes / 60)} hours a week` : "not given"}\nA typical shape for this kind of goal, to adapt not copy: ${mod.milestones.map((m) => m.title).join("; ")}.`;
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

/** Turns the model's JSON into a safe plan: dates computed here, bounds enforced, ids made here. Throws if it is unusable. */
export function parsePlan(data: unknown, input: PlanInput, makeId: () => string = () => crypto.randomUUID()): GeneratedPlan & { note: string } {
  const o = (data ?? {}) as Record<string, unknown>;
  const total = Math.max(1, daysBetween(input.startDate, input.targetDate) + 1);
  const arr = (k: string) => (Array.isArray(o[k]) ? (o[k] as Record<string, unknown>[]) : []);

  const milestones = arr("milestones")
    .map((m) => ({ title: str(m?.title, 200), off: int(m?.dayOffset, 0, total - 1, total - 1), est: int(m?.estMinutes, 0, 60000, 60) }))
    .filter((m) => m.title)
    .slice(0, 12)
    .sort((a, b) => a.off - b.off)
    .map((m) => ({ id: makeId(), title: m.title, dueDate: addDays(input.startDate, m.off), estMinutes: m.est }));
  if (milestones.length < 2) throw new Error("plan too thin");

  const systems = arr("systems")
    .map((s) => ({ title: str(s?.title, 200), perWeek: int(s?.perWeek, 1, 7, 3), minutes: int(s?.minutes, 0, 600, 30) }))
    .filter((s) => s.title)
    .slice(0, 6)
    .map((s) => ({ id: makeId(), ...s, enabled: true }));

  const list = (k: string, max: number) => (Array.isArray(o[k]) ? (o[k] as unknown[]).map((x) => str(x, 300)).filter(Boolean).slice(0, max) : []);
  const strategy = arr("strategy").map((s) => ({ title: str(s?.title, 200), detail: str(s?.detail, 500) })).filter((s) => s.title).slice(0, 8);

  return { moduleKey: getModule(input.moduleKey).key, strategy, milestones, systems, doneWhen: list("doneWhen", 6), metrics: list("metrics", 6), note: str(o.note, 400) };
}
