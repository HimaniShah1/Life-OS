import type { D1Database } from "@cloudflare/workers-types";
import { SLOTS, SLOT_LABELS } from "@/lib/domain/areas";
import { ValidationError } from "./errors";

export interface SlotInfo {
  slot: string;
  label: string;
  isCustom: boolean;
  hasPhoto: boolean;
  updatedAt: string | null;
}

interface SlotRow {
  slot: string;
  label: string;
  is_custom: number;
  r2_key: string | null;
  updated_at: string | null;
}

const toInfo = (r: SlotRow): SlotInfo => ({
  slot: r.slot,
  label: r.label,
  isCustom: r.is_custom === 1,
  hasPhoto: r.r2_key != null,
  updatedAt: r.updated_at,
});

/** Makes sure every built-in slot has a row. Safe to call on every read. */
export async function ensureSlots(db: D1Database): Promise<void> {
  await db.batch(
    SLOTS.map((s) =>
      db.prepare("INSERT OR IGNORE INTO photo_slots (slot, label, is_custom) VALUES (?, ?, 0)").bind(s, SLOT_LABELS[s]),
    ),
  );
}

export async function listSlots(db: D1Database): Promise<SlotInfo[]> {
  await ensureSlots(db);
  const { results } = await db.prepare("SELECT * FROM photo_slots").all<SlotRow>();
  const order = new Map<string, number>(SLOTS.map((s, i) => [s, i]));
  return results
    .map(toInfo)
    .sort((a, b) => (order.get(a.slot) ?? 999) - (order.get(b.slot) ?? 999) || a.label.localeCompare(b.label));
}

export async function slotExists(db: D1Database, slot: string): Promise<boolean> {
  if (!/^[a-z0-9-]{1,40}$/.test(slot)) return false;
  if ((SLOTS as readonly string[]).includes(slot)) {
    await ensureSlots(db);
    return true;
  }
  return (await db.prepare("SELECT 1 AS x FROM photo_slots WHERE slot = ?").bind(slot).first()) != null;
}

export async function setSlotPhoto(db: D1Database, slot: string, r2Key: string): Promise<void> {
  await db
    .prepare("UPDATE photo_slots SET r2_key = ?, updated_at = datetime('now') WHERE slot = ?")
    .bind(r2Key, slot)
    .run();
}

export async function getSlotKey(db: D1Database, slot: string): Promise<string | null> {
  const r = await db.prepare("SELECT r2_key FROM photo_slots WHERE slot = ?").bind(slot).first<{ r2_key: string | null }>();
  return r?.r2_key ?? null;
}

export async function addCustomSlot(db: D1Database, label: string): Promise<SlotInfo> {
  const clean = (label ?? "").trim().replace(/\s+/g, " ");
  if (!clean) throw new ValidationError("Give the slot a name");
  if (clean.length > 40) throw new ValidationError("Slot names are 40 characters at most");
  const key = clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (!key) throw new ValidationError("Use letters or numbers in the name");
  await ensureSlots(db);
  if (await db.prepare("SELECT 1 AS x FROM photo_slots WHERE slot = ?").bind(key).first()) {
    throw new ValidationError("A slot with that name already exists");
  }
  await db.prepare("INSERT INTO photo_slots (slot, label, is_custom) VALUES (?, ?, 1)").bind(key, clean).run();
  return { slot: key, label: clean, isCustom: true, hasPhoto: false, updatedAt: null };
}
