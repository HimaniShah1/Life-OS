import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { getReview, saveReview } from "@/lib/db/reviews";

type Ctx = { params: Promise<{ weekStart: string }> };

export const GET = (_req: Request, { params }: Ctx) =>
  respond(async () => (await getReview(getDb(), (await params).weekStart)) ?? { weekStart: null });

export const PUT = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const b = await readJson(req);
    const week = (await params).weekStart;
    await saveReview(getDb(), week, {
      wins: String(b.wins ?? ""),
      blockers: String(b.blockers ?? ""),
      nextFocus: String(b.nextFocus ?? ""),
    });
    return getReview(getDb(), week);
  });
