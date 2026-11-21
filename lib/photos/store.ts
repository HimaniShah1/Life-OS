import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { getSlotKey, setSlotPhoto, slotExists } from "@/lib/db/photos";

export interface PhotoEnv {
  DB: D1Database;
  PHOTOS: R2Bucket;
}

export const MAX_BYTES = 15 * 1024 * 1024;

const json = (error: string, status: number) => Response.json({ error }, { status });

/** Reads the first bytes, because the browser's `type` is only a claim. Returns null for anything but JPEG, PNG, WebP or GIF. */
export function sniffImage(b: Uint8Array): string | null {
  const at = (i: number, ...v: number[]) => v.every((x, k) => b[i + k] === x);
  if (at(0, 0xff, 0xd8, 0xff)) return "image/jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return "image/webp";
  return null;
}

export async function getPhoto(env: PhotoEnv, slot: string): Promise<Response> {
  if (!(await slotExists(env.DB, slot))) return json("No such photo slot", 404);
  const key = await getSlotKey(env.DB, slot);
  if (!key) return json("No photo in this slot", 404);
  const obj = await env.PHOTOS.get(key);
  if (!obj) return json("No photo in this slot", 404);
  return new Response(obj.body as unknown as BodyInit, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "image/webp",
      "Cache-Control": "private, max-age=300",
    },
  });
}

export async function putPhoto(env: PhotoEnv, slot: string, req: Request): Promise<Response> {
  if (!(await slotExists(env.DB, slot))) return json("No such photo slot", 404);
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES + 64 * 1024) return json("That photo is over 15 MB. Pick a smaller one.", 413);

  let file: unknown;
  try {
    file = (await req.formData()).get("file");
  } catch {
    return json("Upload a photo as a form field named file", 400);
  }
  if (!(file instanceof File)) return json("Upload a photo as a form field named file", 400);
  if (file.size > MAX_BYTES) return json("That photo is over 15 MB. Pick a smaller one.", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return json("That file is not an image this app can store. Use a JPEG, PNG or WebP photo.", 415);

  // One key per slot, so a replacement overwrites and the old file never lingers.
  const key = `slots/${slot}.webp`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: type } });
  await setSlotPhoto(env.DB, slot, key);
  return Response.json({ ok: true });
}
