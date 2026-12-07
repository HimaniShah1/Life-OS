/** The goal "type": how far out a goal looks. */
export type Horizon = "year" | "month" | "week" | "day";

/** Where a goal or task is in its life. Dropped and incomplete are different things. */
export const GOAL_STATUSES = ["planned", "in_progress", "completed", "skipped", "dropped", "carried_forward"] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

/** Closed means the goal will not be worked on again in its own period. */
export const isClosedStatus = (s: GoalStatus) => s === "dropped" || s === "skipped" || s === "carried_forward";

/** Dates are `YYYY-MM-DD` strings, never Date objects. `endDate` is the due date. */
export interface Goal {
  id: number;
  parentId: number | null;
  horizon: Horizon;
  title: string;
  description: string;
  lifeAreaId: number | null;
  status: GoalStatus;
  startDate: string;
  endDate: string;
  estMinutes: number;
  actualMinutes: number;
  /** Leaf progress is current over target. Parents never store progress. */
  target: number;
  current: number;
  unit: string;
  completedAt: string | null;
  imageId: number | null;
  sortOrder: number;
  /** 0 none, 1 low, 2 medium, 3 high. */
  priority: number;
  recurrenceId: number | null;
  carriedFromId: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoalNode extends Goal {
  children: GoalNode[];
  progress: number;
}

/** Ahead, on track, behind, not started, completed or overdue. */
export type PaceStatus = "ahead" | "on-track" | "behind" | "not-started" | "completed" | "overdue";

export interface LifeArea {
  id: number;
  key: string | null;
  name: string;
  description: string;
  imageId: number | null;
  sortOrder: number;
  active: boolean;
}

export interface ImageAsset {
  id: number;
  name: string;
  type: "photo" | "hero" | "library";
  url: string;
  aspect: "portrait" | "landscape" | "square";
  lifeAreaId: number | null;
  hasFile: boolean;
  createdAt: string;
  updatedAt: string;
}
