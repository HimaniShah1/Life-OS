import type { D1Database } from "@cloudflare/workers-types";
import type { LifeArea } from "@/lib/domain/types";
import { NotFoundError, ValidationError } from "./errors";

interface Row {
  id: number; key: string | null; name: string; description: string; image_id: number | null; sort_order: number; active: number;
}
const toArea = (r: Row): LifeArea => ({
  id: r.id, key: r.key, name: r.name, description: r.description, imageId: r.image_id, sortOrder: r.sort_order, active: r.active === 1,
});

export async function listLifeAreas(db: D1Database, opts: { includeInactive?: boolean } = {}): Promise<LifeArea[]> {
  const { results } = await db
    .prepare(`SELECT * FROM life_areas ${opts.includeInactive ? "" : "WHERE active = 1"} ORDER BY sort_order, id`)
    .all<Row>();
  return results.map(toArea);
}

const cleanName = (n: unknown) => {
  const name = typeof n === "string" ? n.trim().replace(/\s+/g, " ") : "";
  if (!name) throw new ValidationError("A life area needs a name");
  if (name.length > 60) throw new ValidationError("Life area names are 60 characters at most");
  return name;
};

async function imageOk(db: D1Database, id: number | null | undefined) {
  if (id == null) return;
  if (!(await db.prepare("SELECT 1 AS x FROM images WHERE id = ?").bind(id).first())) throw new ValidationError("image does not exist");
}

export async function createLifeArea(db: D1Database, input: { name: string; description?: string; imageId?: number | null }): Promise<LifeArea> {
  const name = cleanName(input.name);
  if (await db.prepare("SELECT 1 AS x FROM life_areas WHERE lower(name) = lower(?)").bind(name).first()) {
    throw new ValidationError("A life area with that name already exists");
  }
  await imageOk(db, input.imageId);
  const row = await db
    .prepare(
      `INSERT INTO life_areas (name, description, image_id, sort_order)
       VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM life_areas)) RETURNING *`,
    )
    .bind(name, (input.description ?? "").trim(), input.imageId ?? null)
    .first<Row>();
  return toArea(row!);
}

export async function updateLifeArea(
  db: D1Database,
  id: number,
  patch: { name?: string; description?: string; imageId?: number | null; sortOrder?: number; active?: boolean },
): Promise<LifeArea> {
  const cur = await db.prepare("SELECT * FROM life_areas WHERE id = ?").bind(id).first<Row>();
  if (!cur) throw new NotFoundError("life area not found");
  const name = patch.name !== undefined ? cleanName(patch.name) : cur.name;
  if (patch.imageId !== undefined) await imageOk(db, patch.imageId);
  const row = await db
    .prepare(
      `UPDATE life_areas SET name=?, description=?, image_id=?, sort_order=?, active=?, updated_at=datetime('now') WHERE id=? RETURNING *`,
    )
    .bind(
      name,
      patch.description !== undefined ? patch.description.trim() : cur.description,
      patch.imageId !== undefined ? patch.imageId : cur.image_id,
      patch.sortOrder ?? cur.sort_order,
      patch.active === undefined ? cur.active : patch.active ? 1 : 0,
      id,
    )
    .first<Row>();
  return toArea(row!);
}

export async function reorderLifeAreas(db: D1Database, ids: number[]): Promise<void> {
  await db.batch(ids.map((id, i) => db.prepare("UPDATE life_areas SET sort_order = ?, updated_at = datetime('now') WHERE id = ?").bind(i + 1, id)));
}

/** A life area that goals still use is hidden, not deleted, so those goals keep their area. */
export async function removeLifeArea(db: D1Database, id: number): Promise<"deleted" | "archived"> {
  const used = await db.prepare("SELECT 1 AS x FROM goals WHERE life_area_id = ? LIMIT 1").bind(id).first();
  if (used) {
    await updateLifeArea(db, id, { active: false });
    return "archived";
  }
  await db.prepare("DELETE FROM life_areas WHERE id = ?").bind(id).run();
  return "deleted";
}
