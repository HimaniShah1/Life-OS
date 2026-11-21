import { daysBetween, weekEnd, yearRange } from "./dates";

/** Short lines that push, shown on Home until you write your own in Settings. One per line when stored. */
export const DEFAULT_QUOTES: string[] = [
  "Nobody is coming to save your career. Open the laptop.",
  "You do not need more motivation. You need one hour with no phone.",
  "Everyone wants the result. Few want the boring Tuesday that builds it.",
  "Your future salary is being decided by what you do tonight.",
  "Comparison makes you sad. Skill makes you hireable.",
  "If you are not embarrassed by your old work, you are not growing.",
  "Skills do not care about your mood. Practice anyway.",
  "One hour of real focus beats five hours of looking busy.",
  "The gap between you and the person you admire is mostly reps.",
  "Stop waiting for the right time. The right time is the time you start.",
  "Average people wait to feel ready. Hungry people begin scared.",
  "You will never feel fully ready. Ship it and fix it live.",
  "Nobody remembers who was comfortable. They remember who built something.",
  "Be so good at one thing that ignoring you gets expensive.",
  "Your 20s are not for relaxing. They are for compounding.",
  "Learn the skill, then learn to explain the skill. Both pay.",
  "Every skipped day teaches your brain that quitting works.",
  "A slow day is fine. A zero day is a habit forming.",
  "Do not ask what you can get. Ask what you can become worth.",
  "Hard work is not glamorous. It is just the price of the life you described.",
  "Your competition is practicing right now.",
  "Doing it badly today beats planning it perfectly for a month.",
  "Rejection is tuition. Pay it and keep going.",
  "The version of you in five years is watching what you do this hour.",
  "Read less about success. Do more of the work success is made of.",
  "Discipline is choosing between what you want now and what you want most.",
  "Your network grows when your work gets loud enough to notice.",
  "Stay uncomfortable long enough and it becomes your range.",
  "Do not call it a bad day. Call it data and do the next task.",
  "You said you wanted that life. Act like it for the next ten minutes.",
  "Nobody is born disciplined. They just stopped negotiating with themselves.",
  "A year from now you will wish you had started today.",
  "Make your daily minimum so small you cannot say no, then beat it.",
  "Talent gets attention. Showing up daily gets you the job.",
  "Get one percent better than yesterday and let the maths do the rest.",
  "If it matters to you, it gets a calendar slot, not a someday.",
  "Do not wait for confidence. Collect proof by doing the thing.",
  "Your best work usually starts after you wanted to stop.",
  "The people ahead of you are not smarter. They started earlier and stayed longer.",
  "Spend your energy getting good, not looking good.",
  "Every task you finish is a vote for the person you are becoming.",
  "Hunger is a decision you make again every morning.",
  "Build proof, not excuses. A portfolio speaks louder than a plan.",
  "If your goal does not scare you a little, it is too small.",
  "Protect your focus like it is your salary. It is.",
  "Failing at something hard teaches more than winning at something easy.",
  "You are not behind. You are just not done yet. Keep moving.",
  "Consistency is boring until it is the reason you got the offer.",
  "Today is a rare chance to be better than yesterday. Spend it well.",
  "Fix the next bug. Write the next page. Send the next message.",
  "Time passes whether you use it or not. Use it.",
  "Outwork your doubts. They get quieter when you have results.",
  "You cannot outrun a calendar. You can only fill it with real work.",
  "Dream big, then schedule small. The schedule is what gets done.",
  "Nobody cares about your excuses. Build something they can use.",
  "Be the one who delivers when everyone else is deciding.",
  "Your habits are your real resume. Make them worth reading.",
  "Progress is ugly in the middle. Stay for the end.",
  "Start before you are ready. Learn while you walk.",
  "The only bad study session is the one you skipped.",
  "Raise your standards first. The results will follow.",
  "Close the app, open the work.",
];
export const QUOTES_MAX = 50;
export const QUOTE_MAX = 200;

/** Splits stored text into clean lines. Blank lines and extra spaces are dropped. */
export function parseQuotes(text: string): string[] {
  return text.split("\n").map((l) => l.trim().replace(/\s+/g, " ")).filter(Boolean);
}

/** The same quote all day, a different one tomorrow. */
export function quoteIndex(quotes: string[], today: string): number {
  if (quotes.length === 0) return 0;
  const n = daysBetween("2024-01-01", today);
  return ((n % quotes.length) + quotes.length) % quotes.length;
}

/** Days left counting today, from real dates: the pressure is the calendar, not a made-up number. */
export function timeLeft(today: string): { week: number; year: number } {
  return { week: daysBetween(today, weekEnd(today)) + 1, year: daysBetween(today, yearRange(today).end) + 1 };
}
