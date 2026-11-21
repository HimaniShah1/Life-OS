import type { D1Database, R2Bucket } from "@cloudflare/workers-types";
import { getImageRow, markImageFile, type ASPECTS } from "@/lib/db/images";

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

/** Serves one image by id. The route sits behind Cloudflare Access, so this is never public. */
export async function getImageFile(env: PhotoEnv, id: number): Promise<Response> {
  const row = await getImageRow(env.DB, id);
  if (!row?.r2_key) return json("No image here", 404);
  const obj = await env.PHOTOS.get(row.r2_key);
  if (!obj) return json("No image here", 404);
  return new Response(obj.body as unknown as BodyInit, {
    headers: {
      "Content-Type": obj.httpMetadata?.contentType ?? "image/webp",
      // The page asks with ?v=updatedAt, so a replaced image is fetched fresh while an unchanged one is cached.
      "Cache-Control": "private, max-age=3600",
    },
  });
}

/** Validates an uploaded file field and returns its bytes and real type, or an error response. */
export async function readUpload(req: Request): Promise<{ bytes: Uint8Array; type: string; form: FormData } | Response> {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_BYTES + 64 * 1024) return json("That photo is over 15 MB. Pick a smaller one.", 413);
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return json("Upload a photo as a form field named file", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return json("Upload a photo as a form field named file", 400);
  if (file.size > MAX_BYTES) return json("That photo is over 15 MB. Pick a smaller one.", 413);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) return json("That file is not an image this app can store. Use a JPEG, PNG or WebP photo.", 415);
  return { bytes, type, form };
}

/** Writes the file for an existing image id. A replacement overwrites the same key, so references never change. */
export async function putImageFile(env: PhotoEnv, id: number, bytes: Uint8Array, type: string, aspect?: (typeof ASPECTS)[number]) {
  const row = await getImageRow(env.DB, id);
  const key = row?.r2_key ?? `images/${id}.webp`;
  await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: type } });
  return markImageFile(env.DB, id, key, aspect);
}
