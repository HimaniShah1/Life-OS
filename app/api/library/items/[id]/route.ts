import { getDb } from "@/lib/db";
import { parseId, readJson, respond } from "@/lib/db/http";
import { deleteItem, setItemStatus } from "@/lib/db/library";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => setItemStatus(getDb(), parseId((await params).id), (await readJson(req)).status as "todo" | "done"));
export const DELETE = (_req: Request, { params }: Ctx) => respond(async () => deleteItem(getDb(), parseId((await params).id)));
