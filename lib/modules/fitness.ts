import type { DomainModule } from "./types";

export const fitness: DomainModule = {
  key: "fitness",
  name: "Fitness",
  description: "Training, movement and recovery as a weekly routine, not a to-do list.",
  goalTypes: [{ key: "body", label: "Change my body" }, { key: "performance", label: "Get stronger or faster" }],
  matchesArea: (n) => /health|fit|body|sport|gym|energy/i.test(n),
  strategy: () => [
    { title: "Strength training", detail: "Two to four sessions a week, adding load slowly." },
    { title: "Cardio or a sport", detail: "One or two sessions you actually enjoy." },
    { title: "Daily movement", detail: "Walk. It is the cheapest habit with the best return." },
    { title: "Nutrition", detail: "Protein and a routine you can keep, not a perfect diet." },
    { title: "Recovery", detail: "Sleep and a rest day are part of the plan." },
    { title: "Consistency", detail: "Judge the week by how many sessions happened." },
  ],
  milestones: [
    { title: "Pick a training split and book the sessions", share: 0.5, minutes: 60, foundation: true },
    { title: "Train 3 times a week for 4 weeks in a row", share: 3, minutes: 720 },
    { title: "Settle a nutrition routine you can repeat", share: 2, minutes: 180 },
    { title: "Hit the first strength or fitness target", share: 3, minutes: 720 },
    { title: "Hold the routine for 12 weeks", share: 4, minutes: 1440 },
  ],
  systems: () => [
    { title: "Strength session", perWeek: 3, minutes: 60 },
    { title: "Cardio or sport", perWeek: 2, minutes: 40 },
    { title: "Walk", perWeek: 5, minutes: 30 },
  ],
  metrics: ["Sessions a week", "Weeks in a row on plan", "Strength or pace benchmark"],
  completionCriteria: ["The target is reached", "And the routine has held for 12 weeks"],
  sequential: false,
};
