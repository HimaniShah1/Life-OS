import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { addCustomSlot, listSlots } from "@/lib/db/photos";

export const GET = () => respond(() => listSlots(getDb()));
export const POST = (req: Request) =>
  respond(async () => addCustomSlot(getDb(), String((await readJson(req)).label ?? "")), 201);
