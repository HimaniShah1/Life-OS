import type { DomainModule } from "./types";

export const lifeSkills: DomainModule = {
  key: "life-skills",
  name: "Life skills",
  description: "Everyday abilities: learn it, practise it, use it for real.",
  goalTypes: [{ key: "skill", label: "Learn a life skill" }],
  matchesArea: (n) => /^life$|^do$|cook|home|money|finance|skill|practical|travel/i.test(n),
  strategy: () => [
    { title: "Knowledge", detail: "Learn the basics from one trusted source." },
    { title: "Practice", detail: "Do it small and often, ahead of when you need it." },
    { title: "Real-world use", detail: "Apply it where it counts and note what went wrong." },
  ],
  milestones: [
    { title: "Learn the basics", share: 1.5, minutes: 240, foundation: true },
    { title: "Practise the core moves", share: 3, minutes: 480 },
    { title: "Use it for real, 5 times", share: 3, minutes: 450 },
    { title: "Do it on your own, without notes", share: 2, minutes: 300 },
  ],
  systems: () => [{ title: "Practise", perWeek: 2, minutes: 40 }],
  metrics: ["Times practised", "Times used for real"],
  completionCriteria: ["You do it without looking anything up", "You have done it for real at least 10 times"],
  sequential: true,
};
