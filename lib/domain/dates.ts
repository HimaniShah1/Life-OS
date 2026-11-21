// All dates are YYYY-MM-DD strings. Arithmetic is UTC only, so the system timezone never matters.
const DAY_MS = 86_400_000;

const toMs = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (s: string, n: number) => fromMs(toMs(s) + n * DAY_MS);
export const daysBetween = (a: string, b: string) => Math.round((toMs(b) - toMs(a)) / DAY_MS);

export const weekStart = (s: string) => {
  const dow = (new Date(toMs(s)).getUTCDay() + 6) % 7; // Mon = 0
  return addDays(s, -dow);
};
export const weekEnd = (s: string) => addDays(weekStart(s), 6);

export const monthRange = (s: string) => {
  const [y, m] = s.split("-").map(Number);
  return {
    start: fromMs(Date.UTC(y, m - 1, 1)),
    end: fromMs(Date.UTC(y, m, 0)),
  };
};
export const yearRange = (s: string) => {
  const y = s.slice(0, 4);
  return { start: `${y}-01-01`, end: `${y}-12-31` };
};

/** Formats a date label in en-IN, e.g. "21 Nov". Uses UTC so it matches the stored string. */
export const label = (s: string) =>
  new Date(toMs(s)).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });

/** A real calendar date in YYYY-MM-DD form (rejects 2026-02-31). */
export function isDateString(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return fromMs(toMs(s)) === s;
}

/** ISO week number (Monday start), from the date string alone. */
export function isoWeek(s: string): number {
  const thursday = addDays(weekStart(s), 3);
  const jan1 = `${thursday.slice(0, 4)}-01-01`;
  return Math.floor(daysBetween(jan1, thursday) / 7) + 1;
}
