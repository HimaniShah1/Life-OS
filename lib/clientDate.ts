import { isDateString } from "@/lib/domain/dates";

/** The browser's local calendar date as YYYY-MM-DD. Never use the server clock for "today". */
export function localDateString(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Today's date in a timezone as YYYY-MM-DD. */
export function todayIn(tz: string, now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Client only. The `today` cookie is set by TodaySync and already follows the timezone setting. */
export function getClientToday(): string {
  if (typeof document !== "undefined") {
    const m = /(?:^|; )today=(\d{4}-\d{2}-\d{2})/.exec(document.cookie);
    if (m && isDateString(m[1])) return m[1];
  }
  return localDateString();
}

/** Server side: trust the `today` cookie the browser set, else fall back to the UTC date until the browser sets it. */
export function resolveToday(cookieValue?: string | null, now: Date = new Date()): string {
  return isDateString(cookieValue) ? cookieValue : now.toISOString().slice(0, 10);
}
