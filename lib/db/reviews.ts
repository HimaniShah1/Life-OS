import type { D1Database } from "@cloudflare/workers-types";
import { ValidationError } from "./errors";

export interface Review {
  weekStart: string;
  wins: string;
  blockers: string;
  nextFocus: string;
}

export async function getReview(db: D1Database, weekStart: string): Promise<Review | null> {
  const r = await db
    .prepare("SELECT week_start, wins, blockers, next_focus FROM reviews WHERE week_start = ?")
    .bind(weekStart)
    .first<{ week_start: string; wins: string; blockers: string; next_focus: string }>();
  return r ? { weekStart: r.week_start, wins: r.wins, blockers: r.blockers, nextFocus: r.next_focus } : null;
}

export async function saveReview(db: D1Database, weekStart: string, r: Omit<Review, "weekStart">): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) throw new ValidationError("week must be YYYY-MM-DD");
  await db
    .prepare(
      `INSERT INTO reviews (week_start, wins, blockers, next_focus) VALUES (?,?,?,?)
       ON CONFLICT(week_start) DO UPDATE SET wins=excluded.wins, blockers=excluded.blockers, next_focus=excluded.next_focus`,
    )
    .bind(weekStart, r.wins ?? "", r.blockers ?? "", r.nextFocus ?? "")
    .run();
}
