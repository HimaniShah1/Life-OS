import type { z } from "zod";
import { ValidationError } from "@/lib/db/errors";

/** Reads a JSON body and checks it against a schema. The result is typed from the schema, so routes never touch `any`. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ValidationError("body must be JSON");
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const i = r.error.issues[0];
    throw new ValidationError(`${i.path.join(".") || "body"}: ${i.message}`);
  }
  return r.data;
}
