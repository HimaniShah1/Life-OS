import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { listActivity } from "@/lib/db/activity";

export const GET = (req: Request) =>
  respond(() => {
    const u = new URL(req.url);
    return listActivity(getDb(), { limit: Number(u.searchParams.get("limit")) || 200, fromDay: u.searchParams.get("from") ?? undefined });
  });
