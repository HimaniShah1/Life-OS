import type { Goal } from "@/lib/domain/types";

let n = 0;
/** A goal with sensible defaults. A goal whose current reaches its target is completed, like the server makes it. */
export function goal(over: Partial<Goal> = {}): Goal {
  n += 1;
  const g: Goal = {
    id: n,
    parentId: null,
    horizon: "week",
    title: `g${n}`,
    description: "",
    lifeAreaId: null,
    status: "planned",
    startDate: "2026-11-16",
    endDate: "2026-11-22",
    estMinutes: 0,
    actualMinutes: 0,
    target: 1,
    current: 0,
    unit: "",
    completedAt: null,
    imageId: null,
    sortOrder: 0,
    priority: 0,
    recurrenceId: null,
    carriedFromId: null,
    createdAt: "2026-11-01",
    updatedAt: "2026-11-01",
    ...over,
  };
  if (over.status === undefined && g.target > 0 && g.current >= g.target) g.status = "completed";
  return g;
}
