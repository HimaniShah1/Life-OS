// Usage: npx tsx scripts/seed-photos.ts [--remote]
// Resizes docs/design/photos to WebP (2000px long edge), puts each in the PHOTOS bucket and records it as an image.
// Safe to run twice: an image with the same name is reused and its file replaced. Local by default.
// Starter life areas (from migration 0004) get the matching picture if they have none yet. Everything is editable in Settings.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";

const remote = process.argv.includes("--remote");
const where = remote ? "--remote" : "--local";
const DIR = "docs/design/photos";
const BUCKET = "life-os-photos";
const DB = "life-os-db";

// File name to a readable image name, and which starter life area or Library tile it fits.
const NAMES: Record<string, string> = {
  speaker: "Speaking", meditation: "Calm", "world-travel": "Explore", trek: "Travel", "financial-freedom": "Financial freedom",
  career: "Career", coding: "Coding", fitness: "Fitness", study: "Study", tennis: "Tennis", home: "Home", adventure: "Adventure",
};
const AREA: Record<string, string> = { career: "career", coding: "coding", fitness: "health", trek: "life", study: "learn", "financial-freedom": "finance" };
const TILE: Record<string, string> = { study: "library:learn" };

const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
const run = (args: string[]) => execFileSync("npx", ["wrangler", ...args], { stdio: ["ignore", "pipe", "inherit"] }).toString();
const sql = (query: string) => run(["d1", "execute", DB, where, "--command", query]);
const idOf = (name: string): number | null => {
  const out = run(["d1", "execute", DB, where, "--json", "--command", `SELECT id FROM images WHERE name = ${q(name)} LIMIT 1`]);
  const rows = (JSON.parse(out) as { results: { id: number }[] }[])[0]?.results ?? [];
  return rows[0]?.id ?? null;
};

const out = join(tmpdir(), "life-os-seed");
mkdirSync(out, { recursive: true });
if (!existsSync(DIR)) throw new Error(`${DIR} not found`);

const done: string[] = [];
for (const f of readdirSync(DIR).filter((n) => /\.(png|jpe?g|webp)$/i.test(n))) {
  const base = f.replace(/\.[^.]+$/, "");
  const name = NAMES[base] ?? base;
  const file = join(out, `${base}.webp`);
  await sharp(join(DIR, f)).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toFile(file);
  let id = idOf(name);
  if (id == null) {
    sql(`INSERT INTO images (name, type, aspect) VALUES (${q(name)}, 'photo', 'portrait')`);
    id = idOf(name);
  }
  if (id == null) throw new Error(`could not create image ${name}`);
  const key = `images/${id}.webp`;
  run(["r2", "object", "put", `${BUCKET}/${key}`, "--file", file, "--content-type", "image/webp", where]);
  sql(`UPDATE images SET r2_key = ${q(key)}, url = '/api/images/${id}', updated_at = datetime('now') WHERE id = ${id}`);
  if (AREA[base]) sql(`UPDATE life_areas SET image_id = ${id} WHERE key = ${q(AREA[base])} AND image_id IS NULL`);
  if (TILE[base]) sql(`INSERT INTO image_bindings (key, image_id) VALUES (${q(TILE[base])}, ${id}) ON CONFLICT(key) DO UPDATE SET image_id = COALESCE(image_bindings.image_id, excluded.image_id)`);
  done.push(name);
}
console.log(`Seeded ${done.length} images (${where}): ${done.join(", ")}`);
console.log("Add the rest, or change any of these, from Settings. Hero and Library tiles are set there too.");
