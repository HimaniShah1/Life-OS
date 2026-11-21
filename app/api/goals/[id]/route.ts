import { getDb } from "@/lib/db";
import { deleteGoal, updateGoal } from "@/lib/db/goals";
import { clientDate, parseId, readJson, respond } from "@/lib/db/http";
import { awardIfCompleted } from "@/lib/db/xp";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const goal = await updateGoal(getDb(), parseId((await params).id), await readJson(req));
    await awardIfCompleted(getDb(), goal, clientDate(req));
    return goal;
  });

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => deleteGoal(getDb(), parseId((await params).id)));
