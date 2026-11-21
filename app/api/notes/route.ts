import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { saveNote } from "@/lib/db/library";

export const POST = (req: Request) =>
  respond(async () => {
    const b = await readJson(req);
    return (await saveNote(getDb(), { ownerType: b.ownerType as "goal", ownerId: Number(b.ownerId), body: String(b.body ?? "") })) ?? { ok: true };
  });
