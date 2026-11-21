import { isDateString } from "@/lib/domain/dates";

/** The browser's local calendar date as YYYY-MM-DD. Never use the server clock for "today". */
export function localDateString(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** Client only. */
export const getClientToday = () => localDateString();

/** Server side: trust the `today` cookie the browser set, else fall back to the UTC date until the browser sets it. */
export function resolveToday(cookieValue?: string | null, now: Date = new Date()): string {
  return isDateString(cookieValue) ? cookieValue : now.toISOString().slice(0, 10);
}
