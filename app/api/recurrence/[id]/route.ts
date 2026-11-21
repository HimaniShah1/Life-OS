import { getDb } from "@/lib/db";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { endRule } from "@/lib/db/recurrence";

type Ctx = { params: Promise<{ id: string }> };

/** Stops a repeating task. What it already made stays in the history. */
export const DELETE = (req: Request, { params }: Ctx) =>
  respond(async () => endRule(getDb(), parseId((await params).id), clientDate(req)));
