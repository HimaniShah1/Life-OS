import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { removeList } from "@/lib/db/lists";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = (_req: Request, { params }: Ctx) => respond(async () => removeList(getDb(), parseId((await params).id)));
