import type { DomainModule } from "./types";

export const learning: DomainModule = {
  key: "learning",
  name: "Learning",
  description: "A skill, taken from foundations to a project that proves it.",
  goalTypes: [{ key: "skill", label: "Learn a skill" }, { key: "subject", label: "Understand a subject" }],
  matchesArea: (n) => /learn|study|read|skill|watch/i.test(n),
  strategy: () => [
    { title: "Foundation", detail: "The few ideas everything else sits on." },
    { title: "Concepts", detail: "Break the subject into topics and learn them in order." },
    { title: "Resources", detail: "Choose one good resource per topic. Save the rest for later." },
    { title: "Practice", detail: "Exercises after each topic, until you can do it without looking." },
    { title: "Project", detail: "Use it on something real." },
    { title: "Proof", detail: "Show the result so the learning counts." },
  ],
  milestones: [
    { title: "Learn the foundations", share: 1.5, minutes: 480, foundation: true },
    { title: "Work through the core concepts", share: 3, minutes: 900 },
    { title: "Do a set of practice exercises", share: 2, minutes: 600 },
    { title: "Build a first project", share: 3, minutes: 900 },
    { title: "Show the result to someone", share: 1, minutes: 150 },
  ],
  systems: () => [
    { title: "Study session", perWeek: 3, minutes: 45 },
    { title: "Practice session", perWeek: 2, minutes: 45 },
  ],
  metrics: ["Topics completed", "Practice sessions done", "Resources finished", "Projects shipped"],
  completionCriteria: ["You can do the thing without instructions", "A finished project or result exists"],
  sequential: true,
};
