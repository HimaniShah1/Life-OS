import { promiseCreate } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import { promise } from "@/lib/db/commitments";
import { clientDate, respond } from "@/lib/db/http";

/** "Make it a promise": one more task for its week, if the week has room. Safe to repeat. */
export const POST = (req: Request) =>
  respond(async () => {
    const { goalId } = await parseBody(req, promiseCreate);
    const db = getDb();
    await getSettings(db); // sets the week start for this request
    return promise(db, goalId, clientDate(req));
  });
