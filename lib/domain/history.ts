export interface Event { kind: string; goalId: number | null; day: string }

/**
 * Days on which work was really finished. A task counts for the day of its latest completion,
 * and not at all if it was reopened afterwards. Dropped, carried and skipped tasks are not work done.
 */
export function completedDays(events: Event[]): Set<string> {
  // Events arrive newest first. Take each goal's latest completed or reopened event.
  const seen = new Set<number | string>();
  const days = new Set<string>();
  events.forEach((e, i) => {
    if (e.kind !== "completed" && e.kind !== "reopened") return;
    const key = e.goalId ?? `anon-${i}`;
    if (seen.has(key)) return;
    seen.add(key);
    if (e.kind === "completed") days.add(e.day);
  });
  return days;
}
