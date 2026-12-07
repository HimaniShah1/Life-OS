import { itemSolved } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { setSolved } from "@/lib/db/lists";
import { getSettings } from "@/lib/db/settings";

type Ctx = { params: Promise<{ id: string; number: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const { id, number } = await params;
    const db = getDb();
    await getSettings(db);
    return setSolved(db, parseId(id), parseId(number), (await parseBody(req, itemSolved)).done, clientDate(req));
  });
