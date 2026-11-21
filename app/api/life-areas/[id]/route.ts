import { lifeAreaPatch } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { removeLifeArea, updateLifeArea } from "@/lib/db/lifeareas";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => updateLifeArea(getDb(), parseId((await params).id), await parseBody(req, lifeAreaPatch)));

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => ({ result: await removeLifeArea(getDb(), parseId((await params).id)) }));
