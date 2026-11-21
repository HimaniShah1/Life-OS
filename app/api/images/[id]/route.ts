import { getCloudflareContext } from "@opennextjs/cloudflare";
import { imagePatch } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { parseId, respond } from "@/lib/db/http";
import { ASPECTS, deleteImageRecord, getImageRow, imageUsage, renameImage } from "@/lib/db/images";
import { getImageFile, putImageFile, readUpload, type PhotoEnv } from "@/lib/photos/store";

type Ctx = { params: Promise<{ id: string }> };
const penv = () => getCloudflareContext().env as unknown as PhotoEnv;

export async function GET(_req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "No such image" }, { status: 404 });
  return getImageFile(penv(), id);
}

/** Replaces the file behind an image id. Every goal, area and tile that points at it shows the new picture. */
export async function PUT(req: Request, { params }: Ctx) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0 || !(await getImageRow(getDb(), id))) return Response.json({ error: "No such image" }, { status: 404 });
  const up = await readUpload(req);
  if (up instanceof Response) return up;
  const aspect = ASPECTS.find((a) => a === String(up.form.get("aspect") ?? ""));
  return respond(() => putImageFile(penv(), id, up.bytes, up.type, aspect));
}

export const PATCH = (req: Request, { params }: Ctx) =>
  respond(async () => renameImage(getDb(), parseId((await params).id), (await parseBody(req, imagePatch)).name));

export const DELETE = (_req: Request, { params }: Ctx) =>
  respond(async () => {
    const id = parseId((await params).id);
    const key = await deleteImageRecord(getDb(), id);
    if (key) await penv().PHOTOS.delete(key);
    return { ok: true };
  });

export const HEAD = async (_req: Request, { params }: Ctx) => {
  const usage = await imageUsage(getDb(), Number((await params).id));
  return new Response(null, { headers: { "X-Usage": JSON.stringify(usage) } });
};
