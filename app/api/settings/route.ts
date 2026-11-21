import { settingPut } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { getSettings, setSetting } from "@/lib/db/settings";

export const GET = () => respond(() => getSettings(getDb()));

export const PUT = (req: Request) =>
  respond(async () => {
    const b = await parseBody(req, settingPut);
    await setSetting(getDb(), b.key, b.value);
    return getSettings(getDb());
  });
