import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { getSettings, setSetting } from "@/lib/db/settings";

export const GET = () => respond(() => getSettings(getDb()));

export const PUT = (req: Request) =>
  respond(async () => {
    const b = await readJson(req);
    await setSetting(getDb(), String(b.key), String(b.value));
    return getSettings(getDb());
  });
