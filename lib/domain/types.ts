import type { AreaKey } from "./areas";

export type Horizon = "year" | "month" | "week" | "day";

/** Dates are `YYYY-MM-DD` strings, never Date objects. */
export interface Goal {
  id: number;
  parentId: number | null;
  horizon: Horizon;
  title: string;
  startDate: string;
  endDate: string;
  target: number;
  current: number;
  unit: string;
  estHours: number;
  actualHours: number;
  area: AreaKey;
  createdAt: string;
}

export interface GoalNode extends Goal {
  children: GoalNode[];
  progress: number;
}

export type PaceStatus = "ahead" | "on-track" | "behind" | "not-started" | "ended";
