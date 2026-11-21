import type { Level, PlanInput, StrategyStep } from "@/lib/planning/types";

export interface MilestoneTemplate {
  title: string;
  /** Share of the time window this milestone takes, relative to the others. */
  share: number;
  /** Effort for someone with some experience. Scaled by level. */
  minutes: number;
  /** Dropped for experienced people: they have this already. */
  foundation?: boolean;
}
export interface SystemTemplate { title: string; perWeek: number; minutes: number }

/**
 * A domain module knows how a kind of goal is usually reached. It is deterministic data plus small rules,
 * so planning works with no AI. An AI step can later improve the recommendation; this stays the fallback.
 */
export interface DomainModule {
  key: string;
  name: string;
  /** What this module plans, in one line. */
  description: string;
  goalTypes: { key: string; label: string }[];
  /** Does a life area with this name belong to this module? */
  matchesArea(areaName: string): boolean;
  strategy(input: PlanInput): StrategyStep[];
  milestones: MilestoneTemplate[];
  systems(input: PlanInput): SystemTemplate[];
  /** What to watch: real measures, not scores. */
  metrics: string[];
  /** When the goal can honestly be called done. */
  completionCriteria: string[];
  /** Milestones depend on the one before them. */
  sequential: boolean;
}

export const LEVEL_SCALE: Record<Level, number> = { starting: 1.25, some: 1, experienced: 0.75 };
