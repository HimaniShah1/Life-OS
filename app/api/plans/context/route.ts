import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { commitments } from "@/lib/db/plans";
import { getSettings } from "@/lib/db/settings";

/** What the capacity check needs: the weekly capacity and what recurring rules already take. */
export const GET = () =>
  respond(async () => {
    const db = getDb();
    return { capacityMinutes: (await getSettings(db)).weeklyCapacityMinutes, commitments: await commitments(db) };
  });
