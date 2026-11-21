import { planAccept } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, respond } from "@/lib/db/http";
import { acceptPlan } from "@/lib/db/plans";

/** Accepting a plan creates the goal, its milestones and its recurring systems in one go. */
export const POST = (req: Request) => respond(async () => acceptPlan(getDb(), await parseBody(req, planAccept), clientDate(req)), 201);
