import { cookies } from "next/headers";
import { cache } from "react";
import { resolveToday } from "@/lib/clientDate";
import { getDb } from "@/lib/db";
import { getSettings, todayIn } from "@/lib/db/settings";

/** The app's today. If a timezone is set it wins on every device; otherwise the browser's date, sent as a cookie. */
export const getToday = cache(async (): Promise<string> => {
  const { timezone } = await getSettings(getDb());
  if (timezone) return todayIn(timezone);
  return resolveToday((await cookies()).get("today")?.value);
});
