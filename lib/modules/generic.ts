import type { DomainModule } from "./types";

/** Used when no module fits. Works for any goal: understand it, work on it steadily, finish it. */
export const generic: DomainModule = {
  key: "generic",
  name: "Any goal",
  description: "A simple plan for goals that do not fit a module: start, steady work, finish.",
  goalTypes: [{ key: "goal", label: "A goal" }],
  matchesArea: () => false,
  strategy: () => [
    { title: "Define done", detail: "Write what finished looks like in one sentence." },
    { title: "Work on it steadily", detail: "A few short sessions a week beats one long one." },
    { title: "Check in", detail: "Look at it each week and adjust." },
  ],
  milestones: [
    { title: "Define what done looks like", share: 0.5, minutes: 30, foundation: true },
    { title: "First half of the work", share: 4, minutes: 900 },
    { title: "Second half of the work", share: 4, minutes: 900 },
    { title: "Finish and review", share: 1, minutes: 120 },
  ],
  systems: () => [{ title: "Work on it", perWeek: 3, minutes: 45 }],
  metrics: ["Sessions done", "Milestones completed"],
  completionCriteria: ["The definition of done is met"],
  sequential: true,
};
