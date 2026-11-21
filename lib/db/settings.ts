import type { D1Database } from "@cloudflare/workers-types";
import { setWeekStartsOn } from "@/lib/domain/dates";
import { DEFAULT_MANTRA, MANTRA_MAX } from "@/lib/domain/mantra";
import { DEFAULT_QUOTES, parseQuotes, QUOTE_MAX, QUOTES_MAX } from "@/lib/domain/quotes";
import { ValidationError } from "./errors";

export { todayIn } from "@/lib/clientDate";

export interface Settings {
  weeklyCapacityHours: number;
  dailyCapacityHours: number;
  weeklyCapacityMinutes: number;
  dailyCapacityMinutes: number;
  /** Master switch. Off hides XP, levels and streaks everywhere. The underlying history is kept. */
  gamification: boolean;
  streakEnabled: boolean;
  xpEnabled: boolean;
  /** 0 = Sunday ... 6 = Saturday. */
  weekStartDay: number;
  /** An IANA name such as Asia/Kolkata, or empty to follow the device. */
  timezone: string;
  /** The line over the Home hero. */
  mantra: string;
  /** Lines shown beside the quick actions. */
  quotes: string[];
}

export const SETTING_KEYS = [
  "weekly_capacity_hours", "daily_capacity_hours", "gamification", "streak_enabled", "xp_enabled", "week_start_day", "timezone", "mantra", "quotes",
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

const NUMERIC: string[] = ["weekly_capacity_hours", "daily_capacity_hours"];
const SWITCHES: string[] = ["gamification", "streak_enabled", "xp_enabled"];

export function isTimezone(tz: string): boolean {
  if (tz === "") return true;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export async function getSettings(db: D1Database): Promise<Settings> {
  const { results } = await db.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const weekly = Number(m.weekly_capacity_hours);
  const weeklyCapacityHours = Number.isFinite(weekly) && weekly > 0 ? weekly : 10;
  const daily = Number(m.daily_capacity_hours);
  const dailyCapacityHours = Number.isFinite(daily) && daily > 0 ? daily : weeklyCapacityHours / 7;
  const wsd = Number(m.week_start_day ?? 1);
  const weekStartDay = Number.isInteger(wsd) && wsd >= 0 && wsd <= 6 ? wsd : 1;
  setWeekStartsOn(weekStartDay);
  return {
    weeklyCapacityHours,
    dailyCapacityHours,
    weeklyCapacityMinutes: Math.round(weeklyCapacityHours * 60),
    dailyCapacityMinutes: Math.round(dailyCapacityHours * 60),
    gamification: m.gamification !== "off",
    streakEnabled: m.streak_enabled !== "off",
    xpEnabled: m.xp_enabled !== "off",
    weekStartDay,
    timezone: isTimezone(m.timezone ?? "") ? (m.timezone ?? "") : "",
    mantra: m.mantra?.trim() ? m.mantra : DEFAULT_MANTRA,
    quotes: parseQuotes(m.quotes ?? "").length ? parseQuotes(m.quotes ?? "") : DEFAULT_QUOTES,
  };
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  if (!(SETTING_KEYS as readonly string[]).includes(key)) throw new ValidationError(`unknown setting: ${key}`);
  if (NUMERIC.includes(key)) {
    const n = Number(value);
    if (value.trim() === "" || !Number.isFinite(n) || n <= 0) throw new ValidationError(`${key} must be a number above 0`);
  } else if (SWITCHES.includes(key)) {
    if (value !== "on" && value !== "off") throw new ValidationError(`${key} must be on or off`);
  } else if (key === "week_start_day") {
    const n = Number(value);
    if (value.trim() === "" || !Number.isInteger(n) || n < 0 || n > 6) throw new ValidationError("week_start_day must be 0 (Sunday) to 6 (Saturday)");
  } else if (key === "timezone") {
    if (!isTimezone(value)) throw new ValidationError("timezone must be an IANA name such as Asia/Kolkata");
  }
  if (key === "mantra") {
    const text = value.trim().replace(/\s+/g, " ");
    if (text.length > MANTRA_MAX) throw new ValidationError(`The mantra can be ${MANTRA_MAX} characters at most`);
    if (!text) {
      await db.prepare("DELETE FROM settings WHERE key = 'mantra'").run(); // empty means the default
      return;
    }
    value = text;
  }
  if (key === "quotes") {
    const lines = parseQuotes(value);
    if (lines.length > QUOTES_MAX) throw new ValidationError(`Keep it to ${QUOTES_MAX} quotes at most`);
    if (lines.some((l) => l.length > QUOTE_MAX)) throw new ValidationError(`Each quote can be ${QUOTE_MAX} characters at most`);
    if (lines.length === 0) {
      await db.prepare("DELETE FROM settings WHERE key = 'quotes'").run(); // empty means the defaults
      return;
    }
    value = lines.join("\n");
  }
  await db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value))
    .run();
}
