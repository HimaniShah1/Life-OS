import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import { closeToday, ensureWeek } from "@/lib/db/commitments";
import { ValidationError } from "@/lib/db/errors";
import { respond } from "@/lib/db/http";
import { isDateString } from "@/lib/domain/dates";

type Ctx = { params: Promise<{ day: string }> };

/** "Close today": every promise due that day still open becomes not done. Safe to repeat. */
export const POST = (_req: Request, { params }: Ctx) =>
  respond(async () => {
    const { day } = await params;
    if (!isDateString(day)) throw new ValidationError("day must be YYYY-MM-DD");
    const db = getDb();
    await getSettings(db); // sets the week start for this request
    await ensureWeek(db, day);
    return closeToday(db, day);
  });
