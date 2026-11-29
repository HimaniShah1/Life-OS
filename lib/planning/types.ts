export const LEVELS = ["starting", "some", "experienced"] as const;
export type Level = (typeof LEVELS)[number];

export interface PlanInput {
  title: string;
  moduleKey: string;
  startDate: string;
  targetDate: string;
  level: Level;
  context: string;
  constraints: string;
  /** Minutes a week the user says this goal may take. Null means no limit was given. */
  budgetMinutes: number | null;
}

export interface StrategyStep { title: string; detail: string }
export interface PlanMilestone { id: string; title: string; dueDate: string; estMinutes: number }
export interface PlanSystem { id: string; title: string; perWeek: number; minutes: number; enabled: boolean }

/** What a module proposes. A recommendation: every part can be renamed, moved, removed or added to. */
export interface GeneratedPlan {
  /** The planner's honest remark: what it assumed, and whether the target is realistic. */
  note?: string;
  moduleKey: string;
  strategy: StrategyStep[];
  milestones: PlanMilestone[];
  systems: PlanSystem[];
  doneWhen: string[];
  metrics: string[];
}
