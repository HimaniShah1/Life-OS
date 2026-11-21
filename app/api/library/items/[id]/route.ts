import { z } from "zod";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { deleteItem, setItemStatus, setLinkVerification } from "@/lib/db/library";
import { ITEM_STATUSES, VERIFICATION_STATUSES } from "@/lib/domain/library";

type Ctx = { params: Promise<{ id: string }> };

const patch = z.object({ status: z.enum(ITEM_STATUSES).optional(), verificationStatus: z.enum(VERIFICATION_STATUSES).optional() });

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => {
    const id = parseId((await params).id);
    const b = await parseBody(req, patch);
    let item = null;
    if (b.status) item = await setItemStatus(getDb(), id, b.status);
    if (b.verificationStatus) item = await setLinkVerification(getDb(), id, b.verificationStatus);
    return item ?? { ok: true };
  });
export const DELETE = (_req: Request, { params }: Ctx) => respond(async () => deleteItem(getDb(), parseId((await params).id)));
