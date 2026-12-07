import { parseBody } from "@/lib/api/validate";
import { goalCreate } from "@/lib/api/schemas";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { clientDate, respond } from "@/lib/db/http";
import { createRule, generateInstances } from "@/lib/db/recurrence";
import { createGoalTracked } from "@/lib/db/tasks";
import { ValidationError } from "@/lib/db/errors";

export const GET = () => respond(() => listGoals(getDb()));

export const POST = (req: Request) =>
  respond(async () => {
    const { repeat, ...input } = await parseBody(req, goalCreate);
    const day = clientDate(req);
    const db = getDb();
    if (repeat) {
      if (input.horizon !== "day") throw new ValidationError("only a day task can repeat");
      const rule = await createRule(db, {
        title: input.title,
        description: input.description,
        lifeAreaId: input.lifeAreaId,
        parentId: input.parentId,
        imageId: input.imageId,
        estMinutes: input.estMinutes,
        priority: input.priority,
        frequency: repeat.frequency,
        weekdays: repeat.weekdays,
        dayOfMonth: repeat.dayOfMonth,
        startDate: input.startDate,
        endDate: repeat.until ?? null,
      });
      await generateInstances(db, input.startDate < day ? day : input.startDate);
      return rule;
    }
    return createGoalTracked(db, input as Parameters<typeof createGoalTracked>[1], day);
  }, 201);
