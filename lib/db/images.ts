import type { D1Database } from "@cloudflare/workers-types";
import type { ImageAsset } from "@/lib/domain/types";
import { NotFoundError, ValidationError } from "./errors";

interface Row {
  id: number; name: string; type: ImageAsset["type"]; url: string; r2_key: string | null; aspect: ImageAsset["aspect"];
  life_area_id: number | null; created_at: string; updated_at: string;
}
const toImage = (r: Row): ImageAsset => ({
  id: r.id, name: r.name, type: r.type, url: r.url || `/api/images/${r.id}`, aspect: r.aspect, lifeAreaId: r.life_area_id,
  hasFile: r.r2_key != null, createdAt: r.created_at, updatedAt: r.updated_at,
});

export const ASPECTS = ["portrait", "landscape", "square"] as const;
export const IMAGE_TYPES = ["photo", "hero", "library"] as const;

export async function listImages(db: D1Database): Promise<ImageAsset[]> {
  const { results } = await db.prepare("SELECT * FROM images ORDER BY name COLLATE NOCASE, id").all<Row>();
  return results.map(toImage);
}

export async function getImageRow(db: D1Database, id: number): Promise<Row | null> {
  return db.prepare("SELECT * FROM images WHERE id = ?").bind(id).first<Row>();
}

export async function createImageRecord(
  db: D1Database,
  input: { name: string; type?: ImageAsset["type"]; aspect?: ImageAsset["aspect"]; lifeAreaId?: number | null },
): Promise<ImageAsset> {
  const name = (input.name ?? "").trim();
  if (!name) throw new ValidationError("Give the image a name");
  if (name.length > 80) throw new ValidationError("Image names are 80 characters at most");
  const type = input.type ?? "photo";
  const aspect = input.aspect ?? "portrait";
  if (!IMAGE_TYPES.includes(type)) throw new ValidationError("image type is not valid");
  if (!ASPECTS.includes(aspect)) throw new ValidationError("image aspect is not valid");
  const row = await db
    .prepare("INSERT INTO images (name, type, aspect, life_area_id) VALUES (?,?,?,?) RETURNING *")
    .bind(name, type, aspect, input.lifeAreaId ?? null)
    .first<Row>();
  const r = row!;
  await db.prepare("UPDATE images SET url = ? WHERE id = ?").bind(`/api/images/${r.id}`, r.id).run();
  return toImage({ ...r, url: `/api/images/${r.id}` });
}

/** Records that the file for this image was written (or replaced). Bumping updated_at busts every cache that shows it. */
export async function markImageFile(db: D1Database, id: number, r2Key: string, aspect?: ImageAsset["aspect"]): Promise<ImageAsset> {
  const row = await db
    .prepare("UPDATE images SET r2_key = ?, aspect = COALESCE(?, aspect), updated_at = datetime('now') WHERE id = ? RETURNING *")
    .bind(r2Key, aspect ?? null, id)
    .first<Row>();
  if (!row) throw new NotFoundError("image not found");
  return toImage(row);
}

export type Shape = (typeof ASPECTS)[number];

/** The file for one shape, if that shape has its own framing. */
export async function getVariantKey(db: D1Database, id: number, shape: Shape): Promise<string | null> {
  const r = await db.prepare("SELECT r2_key FROM image_variants WHERE image_id = ? AND aspect = ?").bind(id, shape).first<{ r2_key: string }>();
  return r?.r2_key ?? null;
}

/** Records the file for one shape. Replacing it overwrites the same key, so only the row's timestamp needs a bump. */
export async function setVariantKey(db: D1Database, id: number, shape: Shape, key: string): Promise<void> {
  await db
    .prepare("INSERT INTO image_variants (image_id, aspect, r2_key) VALUES (?,?,?) ON CONFLICT(image_id, aspect) DO UPDATE SET r2_key = excluded.r2_key")
    .bind(id, shape, key)
    .run();
}

/** Every stored object behind an image: its base file and each shape. Read before deleting, because the rows cascade. */
export async function listFileKeys(db: D1Database, id: number): Promise<string[]> {
  const base = (await getImageRow(db, id))?.r2_key;
  const { results } = await db.prepare("SELECT r2_key FROM image_variants WHERE image_id = ?").bind(id).all<{ r2_key: string }>();
  return [...new Set([...(base ? [base] : []), ...results.map((r) => r.r2_key)])];
}

export async function renameImage(db: D1Database, id: number, name: string): Promise<ImageAsset> {
  const n = (name ?? "").trim();
  if (!n) throw new ValidationError("Give the image a name");
  const row = await db.prepare("UPDATE images SET name = ?, updated_at = datetime('now') WHERE id = ? RETURNING *").bind(n, id).first<Row>();
  if (!row) throw new NotFoundError("image not found");
  return toImage(row);
}

/** Deleting an image leaves every goal and area that used it with no image, never a broken reference. */
export async function deleteImageRecord(db: D1Database, id: number): Promise<string | null> {
  const row = await getImageRow(db, id);
  if (!row) throw new NotFoundError("image not found");
  await db.prepare("DELETE FROM images WHERE id = ?").bind(id).run();
  return row.r2_key;
}

export async function getBindings(db: D1Database): Promise<Record<string, number | null>> {
  const { results } = await db.prepare("SELECT key, image_id FROM image_bindings").all<{ key: string; image_id: number | null }>();
  return Object.fromEntries(results.map((r) => [r.key, r.image_id]));
}

const BINDING_KEY = /^(hero|library:(learn|watch|read|do))$/;

export async function setBinding(db: D1Database, key: string, imageId: number | null): Promise<void> {
  if (!BINDING_KEY.test(key)) throw new ValidationError("unknown image binding");
  if (imageId != null && !(await getImageRow(db, imageId))) throw new ValidationError("image does not exist");
  await db
    .prepare("INSERT INTO image_bindings (key, image_id) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET image_id = excluded.image_id")
    .bind(key, imageId)
    .run();
}

/** Which goals and areas use an image, so a replacement is never a surprise. */
export async function imageUsage(db: D1Database, id: number): Promise<{ goals: number; areas: number; bindings: number }> {
  const one = async (sql: string) => (await db.prepare(sql).bind(id).first<{ n: number }>())?.n ?? 0;
  return {
    goals: await one("SELECT COUNT(*) AS n FROM goals WHERE image_id = ?"),
    areas: await one("SELECT COUNT(*) AS n FROM life_areas WHERE image_id = ?"),
    bindings: await one("SELECT COUNT(*) AS n FROM image_bindings WHERE image_id = ?"),
  };
}
