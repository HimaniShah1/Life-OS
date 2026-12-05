import { goalPatch } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { deleteGoal } from "@/lib/db/goals";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { assertUnlocked } from "@/lib/db/locks";
import { updateGoalTracked } from "@/lib/db/tasks";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => updateGoalTracked(getDb(), parseId((await params).id), await parseBody(req, goalPatch), clientDate(req)));

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => {
    const id = parseId((await params).id);
    await assertUnlocked(getDb(), id, "delete");
    return deleteGoal(getDb(), id);
  });
