import { recurrenceCreate } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, respond } from "@/lib/db/http";
import { createRule, generateInstances, listRules } from "@/lib/db/recurrence";

export const GET = () => respond(() => listRules(getDb()));

export const POST = (req: Request) =>
  respond(async () => {
    const b = await parseBody(req, recurrenceCreate);
    const rule = await createRule(getDb(), b);
    const day = clientDate(req);
    await generateInstances(getDb(), b.startDate < day ? day : b.startDate);
    return rule;
  }, 201);
