import { systemPatch } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { updateSystem } from "@/lib/db/plans";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => {
    await updateSystem(getDb(), parseId((await params).id), await parseBody(req, systemPatch), clientDate(req));
    return { ok: true };
  });
