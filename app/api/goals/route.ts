import { getDb } from "@/lib/db";
import { createGoal, listGoals, type NewGoal } from "@/lib/db/goals";
import { readJson, respond } from "@/lib/db/http";

export const GET = () => respond(() => listGoals(getDb()));

export const POST = (req: Request) =>
  respond(async () => createGoal(getDb(), (await readJson(req)) as unknown as NewGoal), 201);
