import { bindingPut } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { getBindings, setBinding } from "@/lib/db/images";

export const GET = () => respond(() => getBindings(getDb()));

export const PUT = (req: Request) =>
  respond(async () => {
    const b = await parseBody(req, bindingPut);
    await setBinding(getDb(), b.key, b.imageId);
    return getBindings(getDb());
  });
