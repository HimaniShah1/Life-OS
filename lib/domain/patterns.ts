import { addDays, daysBetween, monthRange } from "./dates";
import { buildTree, pace } from "./progress";
import type { Goal, GoalNode } from "./types";

// Thresholds from the design doc. Tune here.
export const HOPPING_WINDOW_DAYS = 28;
export const HOPPING_MIN_ADDED = 2;
export const OPEN_FRONTS_MAX = 3;
export const OPEN_FRONTS_LOW = 0.25;
export const STALLED_DAYS = 14;
export const ROUTINE_WEEKS = 3;
export const RISK_WINDOW_DAYS = 30;
export const OVERCOMMIT_RATE = 0.5;
export const OVERCOMMIT_WEEKS = 2;
const TREND_WEEKS = 4;
const TREND_STEP = 0.1;

export interface WeekRecord {
  weekStart: string;
  limit: number;
  committed: number;
  kept: number;
  items: { goalId: number | null; title: string; recurrenceId: number | null; kept: boolean }[];
}

export type PatternKey = "absent" | "deadline_at_risk" | "goal_hopping" | "open_fronts" | "skipped_routine" | "stalled_goal" | "overcommitting" | "trend";

/** One thing the coach can say, with the numbers behind it and the order it would give if it were the worst. */
export interface Fact { key: PatternKey; text: string; order: string; numbers: Record<string, number | string> }

export interface ReviewFacts {
  kind: "week" | "month";
  periodStart: string;
  score: { committed: number; kept: number };
  nextLimit: number | null;
  weekScores: { weekStart: string; committed: number; kept: number }[];
  facts: Fact[];
}

export interface PatternInput {
  goals: Goal[];
  /** Closed weeks, newest first. */
  weeks: WeekRecord[];
  today: string;
  /** The last day she did anything in the app (an activity event), or null. */
  lastCheckIn: string | null;
}

const PRIORITY: PatternKey[] = ["absent", "deadline_at_risk", "goal_hopping", "open_fronts", "skipped_routine", "stalled_goal", "overcommitting", "trend"];
const isOpen = (g: Goal) => g.status === "planned" || g.status === "in_progress";
/** Projects: month and year goals. Weekly goals are the week's promises and day tasks are steps. */
const isProject = (g: Goal) => g.horizon === "month" || g.horizon === "year";
const day = (stamp: string | null) => (stamp ? stamp.slice(0, 10) : null);
const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function flatten(goals: Goal[]): Map<number, GoalNode> {
  const out = new Map<number, GoalNode>();
  const walk = (n: GoalNode) => { out.set(n.id, n); n.children.forEach(walk); };
  buildTree(goals).forEach(walk);
  return out;
}

function descendants(node: GoalNode): GoalNode[] {
  return node.children.flatMap((c) => [c, ...descendants(c)]);
}

/** Every pattern that fired, worst first by the fixed priority. */
export function detectPatterns({ goals, weeks, today, lastCheckIn }: PatternInput): Fact[] {
  const facts: Fact[] = [];
  const nodes = flatten(goals);
  const tops = goals.filter((g) => g.parentId == null && isProject(g) && isOpen(g)).map((g) => nodes.get(g.id)!).filter(Boolean);

  // Absent: whole weeks with no check-ins.
  if (lastCheckIn) {
    const gap = Math.floor(daysBetween(lastCheckIn, today) / 7);
    if (gap >= 1) facts.push({ key: "absent", text: `No check-ins for ${plural(gap, "week")}.`, order: "Open the app tonight and choose this week's promises.", numbers: { weeks: gap, since: lastCheckIn } });
  }

  // Deadline at risk: a longer goal behind pace and ending within the window. Weekly goals are the promises
  // themselves, scored on Sunday, so they never count here.
  for (const g of goals.filter((x) => isProject(x) && isOpen(x))) {
    const n = nodes.get(g.id);
    if (!n) continue;
    const days = daysBetween(today, g.endDate);
    if (days < 0 || days > RISK_WINDOW_DAYS) continue;
    const p = pace(n, today);
    if (p.status !== "behind") continue;
    const points = Math.round(Math.abs(p.delta) * 100);
    facts.push({ key: "deadline_at_risk", text: `${g.title} is ${points} points behind and ends in ${plural(days, "day")}.`, order: `Next week: ${g.title} first, before anything else.`, numbers: { goalId: g.id, points, days } });
  }

  // Goal hopping: more goals added than finished in the window.
  const since = (stamp: string | null) => { const d = day(stamp); return d != null && d <= today && daysBetween(d, today) <= HOPPING_WINDOW_DAYS; };
  const bigGoals = goals.filter(isProject);
  const added = bigGoals.filter((g) => since(g.createdAt)).length;
  const finished = bigGoals.filter((g) => g.status === "completed" && since(g.completedAt)).length;
  if (added >= HOPPING_MIN_ADDED && added > finished) {
    facts.push({ key: "goal_hopping", text: `Added ${plural(added, "goal")} and finished ${finished} in the last ${HOPPING_WINDOW_DAYS} days.`, order: "Next week: no new goals. Finish what's already open.", numbers: { added, finished } });
  }

  // Too many open fronts: many open goals, most barely started.
  const low = tops.filter((n) => n.progress < OPEN_FRONTS_LOW).length;
  if (tops.length > OPEN_FRONTS_MAX && low > tops.length / 2) {
    facts.push({ key: "open_fronts", text: `${tops.length} goals open at once, ${low} of them under ${pct(OPEN_FRONTS_LOW)}.`, order: `Pause all but your top ${OPEN_FRONTS_MAX} goals.`, numbers: { open: tops.length, low } });
  }

  // Skipped routine: a routine (gym, tennis) that kept under half its sessions in each of the last few closed weeks.
  const recent = weeks.slice(0, ROUTINE_WEEKS);
  if (recent.length === ROUTINE_WEEKS) {
    const sessions = goals.filter((g) => g.horizon === "day" && g.recurrenceId != null);
    const inWeek = (rid: number, ws: string) => sessions.filter((g) => g.recurrenceId === rid && g.endDate >= ws && g.endDate <= addDays(ws, 6));
    const routineIds = new Set(sessions.map((g) => g.recurrenceId!));
    for (const rid of routineIds) {
      const missedAll = recent.every((w) => {
        const its = inWeek(rid, w.weekStart);
        return its.length > 0 && its.filter((g) => g.status === "completed").length < its.length / 2;
      });
      if (!missedAll) continue;
      const title = sessions.find((g) => g.recurrenceId === rid)!.title;
      facts.push({ key: "skipped_routine", text: `${title}: under half its sessions kept, ${ROUTINE_WEEKS} weeks running.`, order: `Move ${title} to a different time or make it smaller. Don't let it slip a fourth week.`, numbers: { recurrenceId: rid, weeks: ROUTINE_WEEKS } });
    }
  }

  // Stalled goal: running long enough, nothing finished under it lately.
  for (const n of tops) {
    if (daysBetween(n.startDate, today) < STALLED_DAYS) continue;
    const lastDone = descendants(n).map((d) => day(d.completedAt)).filter((d): d is string => d != null).sort().pop() ?? n.startDate;
    const quiet = daysBetween(lastDone, today);
    if (quiet >= STALLED_DAYS) facts.push({ key: "stalled_goal", text: `Nothing done on ${n.title} for ${quiet} days.`, order: `Do one task for ${n.title} in the next 2 days, or drop it.`, numbers: { goalId: n.id, days: quiet } });
  }

  // Overcommitting: filled the week and kept under half, several weeks running.
  const full = weeks.slice(0, OVERCOMMIT_WEEKS);
  if (full.length === OVERCOMMIT_WEEKS && full.every((w) => w.committed > 0 && w.committed >= w.limit && w.kept / w.committed < OVERCOMMIT_RATE)) {
    facts.push({ key: "overcommitting", text: `Filled the week and kept under half, ${OVERCOMMIT_WEEKS} weeks running.`, order: "Choose fewer than your limit next week, and keep all of them.", numbers: { weeks: OVERCOMMIT_WEEKS } });
  }

  // Trend: kept rate across the last few weeks with promises, oldest to newest.
  const rated = weeks.filter((w) => w.committed > 0).slice(0, TREND_WEEKS).reverse();
  if (rated.length >= 2) {
    const first = rated[0].kept / rated[0].committed;
    const last = rated[rated.length - 1].kept / rated[rated.length - 1].committed;
    const direction = last - first > TREND_STEP ? "rising" : first - last > TREND_STEP ? "falling" : "flat";
    const order = direction === "falling" ? "Next week: keep every promise, even if there are fewer." : direction === "rising" ? "Same rhythm next week. Keep every promise." : "Keep every promise next week to earn more.";
    facts.push({ key: "trend", text: `Kept rate over the last ${rated.length} weeks: ${pct(first)} → ${pct(last)}, ${direction}.`, order, numbers: { from: pct(first), to: pct(last), direction } });
  }

  return facts.sort((a, b) => PRIORITY.indexOf(a.key) - PRIORITY.indexOf(b.key));
}

const total = (ws: WeekRecord[]) => ({ committed: ws.reduce((s, w) => s + w.committed, 0), kept: ws.reduce((s, w) => s + w.kept, 0) });
const scoreOf = (w: WeekRecord) => ({ weekStart: w.weekStart, committed: w.committed, kept: w.kept });

/** The facts for one closed week's review. */
export function weekFacts(input: PatternInput & { weekStart: string; nextLimit: number | null }): ReviewFacts {
  const w = input.weeks.find((x) => x.weekStart === input.weekStart);
  return {
    kind: "week",
    periodStart: input.weekStart,
    score: w ? { committed: w.committed, kept: w.kept } : { committed: 0, kept: 0 },
    nextLimit: input.nextLimit,
    weekScores: w ? [scoreOf(w)] : [],
    facts: detectPatterns(input),
  };
}

/** The facts for one month's review: the weeks that start in that month, nothing prorated. */
export function monthFacts(input: PatternInput & { monthStart: string }): ReviewFacts {
  const { start, end } = monthRange(input.monthStart);
  const inMonth = input.weeks.filter((w) => w.weekStart >= start && w.weekStart <= end).sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  return { kind: "month", periodStart: start, score: total(inMonth), nextLimit: null, weekScores: inMonth.map(scoreOf), facts: detectPatterns(input) };
}
