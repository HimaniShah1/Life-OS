import type { D1Database } from "@cloudflare/workers-types";
import { setWeekStartsOn } from "@/lib/domain/dates";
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
}

export const SETTING_KEYS = [
  "weekly_capacity_hours", "daily_capacity_hours", "gamification", "streak_enabled", "xp_enabled", "week_start_day", "timezone",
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
  await db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value))
    .run();
}
