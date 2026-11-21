import { lifeAreaCreate } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { createLifeArea, listLifeAreas } from "@/lib/db/lifeareas";

export const GET = (req: Request) =>
  respond(() => listLifeAreas(getDb(), { includeInactive: new URL(req.url).searchParams.get("all") === "1" }));

export const POST = (req: Request) => respond(async () => createLifeArea(getDb(), await parseBody(req, lifeAreaCreate)), 201);
