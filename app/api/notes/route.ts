import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { getNote, saveNote } from "@/lib/db/library";

export const POST = (req: Request) =>
  respond(async () => {
    const b = await readJson(req);
    return (await saveNote(getDb(), { ownerType: b.ownerType as "goal", ownerId: Number(b.ownerId), body: String(b.body ?? "") })) ?? { ok: true };
  });

export const GET = (req: Request) =>
  respond(async () => {
    const u = new URL(req.url);
    const note = await getNote(getDb(), "goal", Number(u.searchParams.get("ownerId")));
    return { body: note?.body ?? "" };
  });
