import { addDays, daysBetween } from "./dates";

export interface ListItem { topic: string; number: number }
export interface SolvedItem extends ListItem { doneOn: string | null }

/** Reads lines like "3. Two Pointers: 11, 15, 16". A repeated number counts once, where it first appears. */
export function parseList(text: string): ListItem[] {
  const seen = new Set<number>();
  const out: ListItem[] = [];
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*(?:[-*•]\s*)?(?:\d+\s*[.)]\s*)?([^:]+):(.+)$/);
    if (!m || !/^[\s\d,#;]+$/.test(m[2])) continue;
    for (const raw of m[2].match(/\d+/g) ?? []) {
      const number = Number(raw);
      if (number < 1 || number > 100_000 || seen.has(number)) continue;
      seen.add(number);
      out.push({ topic: m[1].trim().slice(0, 100), number });
    }
  }
  return out;
}

/** Today's problems: the ones solved today plus the next unsolved, `share` in all. */
export function todayItems<T extends SolvedItem>(items: T[], share: number, today: string): T[] {
  const done = items.filter((i) => i.doneOn === today);
  const next = items.filter((i) => i.doneOn == null).slice(0, Math.max(0, share - done.length));
  const picked = new Set([...done, ...next]);
  return items.filter((i) => picked.has(i));
}

/** When the list will be finished: at the planned weekly amount until there is a week of results, then at the real pace. */
export function finishEstimate(o: { remaining: number; solved: number; perWeek: number; startedOn: string; today: string }): { date: string; basis: "plan" | "pace" } | null {
  if (o.remaining <= 0) return null;
  const days = daysBetween(o.startedOn, o.today);
  const real = days >= 7 && o.solved > 0;
  const perDay = real ? o.solved / days : o.perWeek / 7;
  return { date: addDays(o.today, Math.ceil(o.remaining / perDay - 1e-9) - 1), basis: real ? "pace" : "plan" };
}
