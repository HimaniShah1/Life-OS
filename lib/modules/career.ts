import type { DomainModule } from "./types";

export const career: DomainModule = {
  key: "career",
  name: "Career",
  description: "A job or a level you want, built from skills, proof and conversations.",
  goalTypes: [{ key: "role", label: "Get a role" }, { key: "level-up", label: "Get better at the job" }],
  matchesArea: (n) => /career|work|job|cod|engineer|dev/i.test(n),
  strategy: () => [
    { title: "Fix the skill gaps", detail: "Data structures, system design and backend fundamentals, in that order of weakness." },
    { title: "Build proof", detail: "One or two projects you can explain end to end." },
    { title: "Make yourself findable", detail: "A sharp resume and a LinkedIn profile that says what you do." },
    { title: "Talk to people", detail: "Referrals and conversations beat cold applications." },
    { title: "Apply on a rhythm", detail: "A steady number of applications a week, tracked." },
    { title: "Prepare for interviews", detail: "Practice out loud, review every interview you do." },
  ],
  milestones: [
    { title: "List skill gaps and pick a study plan", share: 0.5, minutes: 120, foundation: true },
    { title: "Finish core data structures and algorithms practice", share: 2, minutes: 1800 },
    { title: "Finish system design basics", share: 1.5, minutes: 900 },
    { title: "Ship one project worth showing", share: 2, minutes: 1500 },
    { title: "Rewrite resume and LinkedIn profile", share: 0.5, minutes: 180 },
    { title: "Start applying and tracking applications", share: 1, minutes: 600 },
    { title: "Complete 5 mock interviews", share: 1, minutes: 450 },
    { title: "Reach the interview stage at 5 companies", share: 1.5, minutes: 600 },
  ],
  systems: () => [
    { title: "Data structures and algorithms practice", perWeek: 4, minutes: 60 },
    { title: "Build the project", perWeek: 3, minutes: 60 },
    { title: "Reach out to someone in your field", perWeek: 2, minutes: 20 },
    { title: "Send applications", perWeek: 2, minutes: 45 },
  ],
  metrics: ["Problems solved", "Applications sent", "Interviews reached", "Hours of project work"],
  completionCriteria: ["An offer in hand that meets the goal", "Or: every milestone done and interviews running steadily"],
  sequential: true,
};
