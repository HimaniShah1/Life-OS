import type { Goal, GoalStatus } from "./types";

type S = Pick<Goal, "status" | "current" | "target" | "actualMinutes">;

/**
 * Keeps status and measured progress in step, so a screen never has to.
 * An explicit status wins. Otherwise reaching the target completes a goal, and lowering it reopens it.
 */
export function resolveStatus(next: S, explicit?: GoalStatus): { status: GoalStatus; current: number } {
  let { status, current } = next;
  if (explicit) {
    status = explicit;
    if (status === "completed" && current < next.target) current = next.target;
    if ((status === "planned" || status === "in_progress") && current >= next.target) current = 0;
    return { status, current };
  }
  if (next.target > 0 && current >= next.target) return { status: "completed", current };
  if (status === "completed") status = next.actualMinutes > 0 || current > 0 ? "in_progress" : "planned";
  else if (status === "planned" && (current > 0 || next.actualMinutes > 0)) status = "in_progress";
  return { status, current };
}
