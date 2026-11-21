import { NotFoundError, ValidationError } from "./errors";

/** Runs a handler and turns known errors into JSON responses with the right status. */
export async function respond(fn: () => Promise<unknown>, okStatus = 200): Promise<Response> {
  try {
    const body = await fn();
    return Response.json(body ?? { ok: true }, { status: okStatus });
  } catch (e) {
    if (e instanceof ValidationError) return Response.json({ error: e.message }, { status: 400 });
    if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 });
    console.error(e);
    return Response.json({ error: "Something went wrong" }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    if (b && typeof b === "object" && !Array.isArray(b)) return b as Record<string, unknown>;
  } catch {}
  throw new ValidationError("body must be a JSON object");
}

export function parseId(raw: string): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) throw new ValidationError("id must be a positive integer");
  return n;
}
