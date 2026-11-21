import type { D1Database } from "@cloudflare/workers-types";
import { ValidationError } from "./errors";

export interface Settings {
  weeklyCapacityHours: number;
  dailyCapacityHours: number;
  gamification: boolean;
}

const NUMERIC = ["weekly_capacity_hours", "daily_capacity_hours"];
const KEYS = [...NUMERIC, "gamification"];

export async function getSettings(db: D1Database): Promise<Settings> {
  const { results } = await db.prepare("SELECT key, value FROM settings").all<{ key: string; value: string }>();
  const m = Object.fromEntries(results.map((r) => [r.key, r.value]));
  const weekly = Number(m.weekly_capacity_hours);
  const weeklyCapacityHours = Number.isFinite(weekly) && weekly > 0 ? weekly : 10;
  const daily = Number(m.daily_capacity_hours);
  return {
    weeklyCapacityHours,
    dailyCapacityHours: Number.isFinite(daily) && daily > 0 ? daily : weeklyCapacityHours / 7,
    gamification: m.gamification !== "off",
  };
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
  if (!KEYS.includes(key)) throw new ValidationError(`unknown setting: ${key}`);
  if (NUMERIC.includes(key)) {
    const n = Number(value);
    if (value.trim() === "" || !Number.isFinite(n) || n <= 0) throw new ValidationError(`${key} must be a number above 0`);
  } else if (value !== "on" && value !== "off") {
    throw new ValidationError(`${key} must be on or off`);
  }
  await db
    .prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .bind(key, String(value))
    .run();
}
