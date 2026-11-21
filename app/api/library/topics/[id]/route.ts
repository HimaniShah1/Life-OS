import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { deleteTopic, getTopic } from "@/lib/db/library";

type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) => respond(async () => getTopic(getDb(), parseId((await params).id)));
export const DELETE = (_req: Request, { params }: Ctx) => respond(async () => deleteTopic(getDb(), parseId((await params).id)));
