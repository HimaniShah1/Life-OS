import { lifeAreaReorder } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { listLifeAreas, reorderLifeAreas } from "@/lib/db/lifeareas";

export const POST = (req: Request) =>
  respond(async () => {
    await reorderLifeAreas(getDb(), (await parseBody(req, lifeAreaReorder)).ids);
    return listLifeAreas(getDb(), { includeInactive: true });
  });
