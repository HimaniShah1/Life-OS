// Usage: npx tsx scripts/seed-photos.ts [--remote]
// Resizes docs/design/photos to WebP (2000px long edge) and puts them in the PHOTOS bucket,
// then records each in the photo_slots table. Local by default.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { SLOT_LABELS } from "../lib/domain/areas";

const remote = process.argv.includes("--remote");
const where = remote ? "--remote" : "--local";
const DIR = "docs/design/photos";
const BUCKET = "life-os-photos";
const DB = "life-os-db";

// Himani's file names differ from the slot names. adventure has no built-in slot, so it becomes a custom one.
const MAP: Record<string, string> = {
  speaker: "speaking",
  meditation: "calm",
  "world-travel": "explore",
  trek: "travel",
  adventure: "adventure",
};
const CUSTOM: Record<string, string> = { adventure: "Adventure" };
const BUILTIN_EMPTY = ["friends", "family", "relationship", "vision"];

const run = (args: string[]) => execFileSync("npx", ["wrangler", ...args], { stdio: ["ignore", "pipe", "inherit"] });
const sql = (q: string) => run(["d1", "execute", DB, where, "--command", q]);

const out = join(tmpdir(), "life-os-seed");
mkdirSync(out, { recursive: true });

if (!existsSync(DIR)) throw new Error(`${DIR} not found`);
const seeded: string[] = [];
for (const f of readdirSync(DIR).filter((n) => /\.(png|jpe?g|webp)$/i.test(n))) {
  const name = f.replace(/\.[^.]+$/, "");
  const slot = MAP[name] ?? name;
  const file = join(out, `${slot}.webp`);
  await sharp(join(DIR, f)).rotate().resize({ width: 2000, height: 2000, fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toFile(file);
  run(["r2", "object", "put", `${BUCKET}/slots/${slot}.webp`, "--file", file, "--content-type", "image/webp", where]);
  const label = CUSTOM[name] ?? slot;
  if (CUSTOM[name]) sql(`INSERT OR IGNORE INTO photo_slots (slot, label, is_custom) VALUES ('${slot}', '${label}', 1)`);
  else sql(`INSERT OR IGNORE INTO photo_slots (slot, label, is_custom) VALUES ('${slot}', '${SLOT_LABELS[slot] ?? slot}', 0)`);
  sql(`UPDATE photo_slots SET r2_key = 'slots/${slot}.webp', updated_at = datetime('now') WHERE slot = '${slot}'`);
  seeded.push(slot);
}
console.log(`Seeded ${seeded.length} slots (${where}): ${seeded.join(", ")}`);
console.log(`No file for: ${BUILTIN_EMPTY.filter((s) => !seeded.includes(s)).join(", ") || "none"}. Upload these from Settings.`);
