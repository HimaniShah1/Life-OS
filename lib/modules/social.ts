import type { DomainModule } from "./types";

export const social: DomainModule = {
  key: "social",
  name: "Social and LinkedIn",
  description: "Public presence: posting, networking and speaking, built so people can find and invite you.",
  goalTypes: [{ key: "audience", label: "Grow an audience" }, { key: "speaker", label: "Get invited to speak" }],
  matchesArea: (n) => /social|linkedin|audience|brand|speak/i.test(n),
  strategy: () => [
    { title: "Build public technical authority", detail: "Pick 3 or 4 topics you can speak about with proof." },
    { title: "Grow your LinkedIn presence", detail: "Post on a rhythm and comment where your people are." },
    { title: "Build speaking proof", detail: "A few strong talks, recorded or written up." },
    { title: "Build a network", detail: "Know organisers and other speakers by name." },
    { title: "Find speaking opportunities", detail: "Keep a list of meetups, conferences and podcasts with deadlines." },
    { title: "Pitch and deliver", detail: "Apply, speak, then reuse the talk as content." },
  ],
  milestones: [
    { title: "Define 3 or 4 content pillars", share: 0.5, minutes: 90, foundation: true },
    { title: "Publish 30 posts", share: 4, minutes: 1350 },
    { title: "Build 3 strong presentations", share: 3, minutes: 900 },
    { title: "Give a first meetup talk", share: 1.5, minutes: 360 },
    { title: "Build a speaker profile and talk proposals", share: 1, minutes: 240 },
    { title: "Apply to 10 speaking opportunities", share: 2, minutes: 600 },
  ],
  systems: () => [
    { title: "Write and publish a post", perWeek: 3, minutes: 45 },
    { title: "Leave 5 thoughtful comments", perWeek: 1, minutes: 30 },
    { title: "Networking: message or meet someone", perWeek: 2, minutes: 20 },
    { title: "Research one speaking opportunity", perWeek: 1, minutes: 30 },
  ],
  metrics: ["Posts published", "Talks given", "Speaking applications sent", "People in your network who run events"],
  completionCriteria: ["You have been invited to speak at least once", "Or: you have applied widely and have proof assets ready"],
  sequential: false,
};
