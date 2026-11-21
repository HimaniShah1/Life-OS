import type { Goal } from "@/lib/domain/types";

let n = 0;
export function goal(over: Partial<Goal> = {}): Goal {
  n += 1;
  return {
    id: n,
    parentId: null,
    horizon: "week",
    title: `g${n}`,
    startDate: "2026-11-16",
    endDate: "2026-11-22",
    target: 1,
    current: 0,
    unit: "",
    estHours: 0,
    actualHours: 0,
    area: "life",
    createdAt: "2026-11-01",
    ...over,
  };
}
