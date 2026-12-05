import { weekChoose } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import { chooseCommitments, ensureWeek, getWeekPlan, listCommitments } from "@/lib/db/commitments";
import { ValidationError } from "@/lib/db/errors";
import { clientDate, respond } from "@/lib/db/http";
import { isDateString } from "@/lib/domain/dates";

type Ctx = { params: Promise<{ weekStart: string }> };

const weekParam = async (params: Ctx["params"]) => {
  const { weekStart } = await params;
  if (!isDateString(weekStart)) throw new ValidationError("week must be YYYY-MM-DD");
  return weekStart;
};

/** The week's limit, its state and its promises. */
export const GET = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const db = getDb();
    await getSettings(db); // sets the week start for this request
    await ensureWeek(db, clientDate(req));
    const ws = await weekParam(params);
    return { plan: await getWeekPlan(db, ws), commitments: await listCommitments(db, ws) };
  });

/** Her choice for the week. Refused past the earned limit. */
export const PUT = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const db = getDb();
    await getSettings(db); // sets the week start for this request
    const day = clientDate(req);
    await ensureWeek(db, day);
    const { goalIds } = await parseBody(req, weekChoose);
    return chooseCommitments(db, await weekParam(params), goalIds, day);
  });
