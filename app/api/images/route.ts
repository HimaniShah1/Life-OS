import { getCloudflareContext } from "@opennextjs/cloudflare";
import { ASPECTS, IMAGE_TYPES, createImageRecord, listImages } from "@/lib/db/images";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { putImageFile, readUpload, type PhotoEnv } from "@/lib/photos/store";

export const GET = () => respond(() => listImages(getDb()));

/** Multipart: file, name, and optionally type, aspect, lifeAreaId. The browser sends the already cropped image. */
export async function POST(req: Request) {
  const up = await readUpload(req);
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
    return putImageFile(getCloudflareContext().env as unknown as PhotoEnv, rec.id, up.bytes, up.type);
  }, 201);
}
