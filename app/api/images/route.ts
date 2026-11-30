import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ASPECTS, IMAGE_TYPES, createImageRecord, listImages } from "@/lib/db/images";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { putImageFile, putImageShapes, readImageUpload, type PhotoEnv } from "@/lib/photos/store";

export const GET = () => respond(() => listImages(getDb()));

/** Multipart: a cropped file per shape (portrait, landscape, square) or a single file, plus name, and optionally type, aspect, lifeAreaId. */
export async function POST(req: Request) {
  const up = await readImageUpload(req);
  if (up instanceof Response) return up;
  const f = up.form;
  const aspect = String(f.get("aspect") ?? "portrait");
  const type = String(f.get("type") ?? "photo");
  const lifeAreaId = f.get("lifeAreaId") ? Number(f.get("lifeAreaId")) : null;
  return respond(async () => {
    const rec = await createImageRecord(getDb(), {
      name: String(f.get("name") ?? ""),
      type: IMAGE_TYPES.find((t) => t === type),
      aspect: ASPECTS.find((a) => a === aspect),
      lifeAreaId: Number.isInteger(lifeAreaId) ? lifeAreaId : null,
    });
    const env = getCloudflareContext().env as unknown as PhotoEnv;
    const primary = ASPECTS.find((a) => a === aspect);
    return "shapes" in up ? putImageShapes(env, rec.id, up.shapes, primary) : putImageFile(env, rec.id, up.bytes, up.type);
  }, 201);
}
