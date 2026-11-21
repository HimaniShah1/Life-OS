import { getDb } from "@/lib/db";
import { createGoal, listGoals, type NewGoal } from "@/lib/db/goals";
import { clientDate, readJson, respond } from "@/lib/db/http";
import { awardIfCompleted } from "@/lib/db/xp";

export const GET = () => respond(() => listGoals(getDb()));

export const POST = (req: Request) =>
  respond(async () => {
    const goal = await createGoal(getDb(), (await readJson(req)) as unknown as NewGoal);
    await awardIfCompleted(getDb(), goal, clientDate(req));
    return goal;
  }, 201);
