import { daysBetween, weekEnd, yearRange } from "./dates";

/** Short lines that push, shown on Home until you write your own in Settings. One per line when stored. */
export const DEFAULT_QUOTES: string[] = [
  "Small, consistent effort compounds.",
  "Nobody is coming to do it for you. Start the next task.",
  "The week you are in is the only one you can still change.",
  "You are one decision away from a different year.",
  "Hunger beats talent on the days talent stays home.",
  "Done today is worth ten times planned for tomorrow.",
  "Comfort is expensive. You pay for it with the life you said you wanted.",
  "Do the next small thing. Then do the one after it.",
  "Ambition without a calendar is just a wish.",
  "Another day will not feel different. Act before it feels right.",
  "Be the person your goals need you to be, starting with the next hour.",
  "Every skipped day is a vote for the old you.",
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
