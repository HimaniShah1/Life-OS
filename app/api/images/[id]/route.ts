import { getCloudflareContext } from "@opennextjs/cloudflare";
import { imagePatch } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { ASPECTS, deleteImageRecord, getImageRow, imageUsage, listFileKeys, renameImage } from "@/lib/db/images";
import { getImageFile, putImageFile, putImageShapes, readImageUpload, type PhotoEnv } from "@/lib/photos/store";

type Ctx = { params: Promise<{ id: string }> };
const penv = () => getCloudflareContext().env as unknown as PhotoEnv;

export async function GET(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "No such image" }, { status: 404 });
  return getImageFile(penv(), id, new URL(req.url).searchParams.get("shape"));
}

/** Replaces the picture behind an image id, one framed file per shape. Every goal, area and tile that points at it follows. */
export async function PUT(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || !(await getImageRow(getDb(), id))) return Response.json({ error: "No such image" }, { status: 404 });
  const up = await readImageUpload(req);
  if (up instanceof Response) return up;
  const aspect = ASPECTS.find((a) => a === String(up.form.get("aspect") ?? ""));
  return respond(() => ("shapes" in up ? putImageShapes(penv(), id, up.shapes, aspect) : putImageFile(penv(), id, up.bytes, up.type, aspect)));
}

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => renameImage(getDb(), parseId((await params).id), (await parseBody(req, imagePatch)).name));

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => {
    const id = parseId((await params).id);
    const keys = await listFileKeys(getDb(), id); // before the row goes: the shapes cascade with it
    await deleteImageRecord(getDb(), id);
    for (const k of keys) await penv().PHOTOS.delete(k);
    return { ok: true };
  });

export const HEAD = async (_req: Request, { params }: Ctx) => {
  const usage = await imageUsage(getDb(), Number((await params).id));
  return new Response(null, { headers: { "X-Usage": JSON.stringify(usage) } });
};
