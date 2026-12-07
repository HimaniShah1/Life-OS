import { listSave } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, respond } from "@/lib/db/http";
import { saveList } from "@/lib/db/lists";
import { getSettings } from "@/lib/db/settings";

export const POST = (req: Request) =>
  respond(async () => {
    const db = getDb();
    await getSettings(db); // sets the week start before weeks are worked out
    return saveList(db, await parseBody(req, listSave), clientDate(req));
  }, 201);
