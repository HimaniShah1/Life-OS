import { getDb } from "@/lib/db";
import { deleteGoal, updateGoal } from "@/lib/db/goals";
import { parseId, readJson, respond } from "@/lib/db/http";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => updateGoal(getDb(), parseId((await params).id), await readJson(req)));

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => deleteGoal(getDb(), parseId((await params).id)));
