import { goalAction } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { clientDate, parseId, respond } from "@/lib/db/http";
import { carryTask, completeTask, dropTask, reopenTask, skipTask, startTask } from "@/lib/db/tasks";

type Ctx = { params: Promise<{ id: string }> };

/** One endpoint for the things you do to a task. Every action is safe to repeat. */
export const POST = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const id = parseId((await params).id);
    const a = await parseBody(req, goalAction);
    const day = clientDate(req);
    const db = getDb();
    switch (a.action) {
      case "complete": return completeTask(db, id, day);
      case "reopen": return reopenTask(db, id, day);
      case "start": return startTask(db, id, day);
      case "skip": return skipTask(db, id, day);
      case "drop": return dropTask(db, id, day);
      case "carry": return carryTask(db, id, day, a.nextWeekStart);
    }
  });
