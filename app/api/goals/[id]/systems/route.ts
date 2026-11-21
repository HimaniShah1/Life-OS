import { systemCreate } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { addSystem } from "@/lib/db/plans";

type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  respond(async () => {
    await addSystem(getDb(), parseId((await params).id), await parseBody(req, systemCreate), clientDate(req));
    return { ok: true };
  }, 201);
