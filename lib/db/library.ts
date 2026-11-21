import type { D1Database } from "@cloudflare/workers-types";
import { LIBRARY_KINDS, topicProgress, type LibraryItem, type LibraryKind, type Note, type Topic } from "@/lib/domain/library";
import { NotFoundError, ValidationError } from "./errors";

export { topicProgress };
export type { LibraryItem, LibraryKind, Note, Topic };

interface ItemRow {
  id: number; topic_id: number | null; kind: LibraryKind; title: string; link: string;
  link_status: LibraryItem["linkStatus"]; status: LibraryItem["status"]; position: number; completed_at: string | null;
}
const toItem = (r: ItemRow): LibraryItem => ({
  id: r.id, topicId: r.topic_id, kind: r.kind, title: r.title, link: r.link, linkStatus: r.link_status,
  status: r.status, position: r.position, completedAt: r.completed_at,
});

const assertKind = (k: unknown): LibraryKind => {
  if (!LIBRARY_KINDS.includes(k as LibraryKind)) throw new ValidationError("kind must be learn, watch, read or do");
  return k as LibraryKind;
};

/** Only http and https links are kept, so a javascript: link can never be saved. */
export function cleanUrl(url: unknown): string {
  if (url == null || url === "") return "";
  if (typeof url !== "string") throw new ValidationError("link must be text");
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    throw new ValidationError("link must start with http:// or https://");
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new ValidationError("link must start with http:// or https://");
  return u.toString();
}

export async function createTopic(db: D1Database, name: string, kind: LibraryKind = "learn", clientOpId?: string): Promise<Topic> {
  const title = (name ?? "").trim();
  if (!title) throw new ValidationError("topic name is required");
  assertKind(kind);
  const dupe = await db.prepare("SELECT id, kind, title FROM topics WHERE kind = ? AND lower(title) = lower(?)").bind(kind, title).first<Topic>();
  if (dupe) return dupe; // a replayed or repeated add never makes a second folder
  const row = await db.prepare("INSERT INTO topics (kind, title) VALUES (?, ?) RETURNING id, kind, title").bind(kind, title).first<Topic>();
  void clientOpId;
  return row!;
}

export async function listTopics(db: D1Database, kind: LibraryKind): Promise<Topic[]> {
  const { results } = await db.prepare("SELECT id, kind, title, roadmap_at AS roadmapAt FROM topics WHERE kind = ? ORDER BY id").bind(kind).all<Topic>();
  return results;
}

export async function deleteTopic(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM topics WHERE id = ?").bind(id).run();
}

export async function addItem(
  db: D1Database,
  input: { kind: LibraryKind; topicId?: number | null; title: string; url?: string; clientOpId?: string; linkStatus?: "none" | "verified" | "unverified" },
): Promise<LibraryItem> {
  if (input.clientOpId) {
    const prior = await db.prepare("SELECT * FROM library_items WHERE client_op_id = ?").bind(input.clientOpId).first<ItemRow>();
    if (prior) return toItem(prior);
  }
  const kind = assertKind(input.kind);
  const title = (input.title ?? "").trim();
  if (!title) throw new ValidationError("title is required");
  const link = cleanUrl(input.url);
  if (input.topicId != null) {
    const t = await db.prepare("SELECT 1 AS x FROM topics WHERE id = ?").bind(input.topicId).first();
    if (!t) throw new ValidationError("topic does not exist");
  }
  const status = link ? (input.linkStatus ?? "none") : "none";
  const row = await db
    .prepare(
      `INSERT INTO library_items (topic_id, kind, title, link, link_status, position, client_op_id)
       VALUES (?, ?, ?, ?, ?, (SELECT COALESCE(MAX(position), 0) + 1 FROM library_items WHERE topic_id IS ?), ?) RETURNING *`,
    )
    .bind(input.topicId ?? null, kind, title, link, status, input.topicId ?? null, input.clientOpId ?? null)
    .first<ItemRow>();
  return toItem(row!);
}

export async function listItems(db: D1Database, kind: LibraryKind): Promise<LibraryItem[]> {
  const { results } = await db.prepare("SELECT * FROM library_items WHERE kind = ? ORDER BY position, id").bind(kind).all<ItemRow>();
  return results.map(toItem);
}

export async function setItemStatus(db: D1Database, id: number, status: "todo" | "done"): Promise<LibraryItem> {
  if (status !== "todo" && status !== "done") throw new ValidationError("status must be todo or done");
  const row = await db
    .prepare(
      `UPDATE library_items SET status = ?1,
         completed_at = CASE WHEN ?1 = 'done' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END
       WHERE id = ?2 RETURNING *`,
    )
    .bind(status, id)
    .first<ItemRow>();
  if (!row) throw new NotFoundError("item not found");
  return toItem(row);
}

export async function toggleItem(db: D1Database, id: number): Promise<LibraryItem> {
  const cur = await db.prepare("SELECT status FROM library_items WHERE id = ?").bind(id).first<{ status: "todo" | "done" }>();
  if (!cur) throw new NotFoundError("item not found");
  return setItemStatus(db, id, cur.status === "done" ? "todo" : "done");
}

export async function deleteItem(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM library_items WHERE id = ?").bind(id).run();
}

const COL = { goal: "goal_id", topic: "topic_id", item: "item_id" } as const;

/** One note per owner. Saving an empty body removes it. */
export async function saveNote(
  db: D1Database,
  input: { ownerType: Note["ownerType"]; ownerId: number; body: string },
): Promise<Note | null> {
  const col = COL[input.ownerType];
  if (!col) throw new ValidationError("ownerType must be goal, topic or item");
  if (!Number.isInteger(input.ownerId) || input.ownerId <= 0) throw new ValidationError("ownerId is invalid");
  const body = (input.body ?? "").toString();
  if (body.length > 20_000) throw new ValidationError("note is too long");
  const table = { goal: "goals", topic: "topics", item: "library_items" }[input.ownerType];
  if (!(await db.prepare(`SELECT 1 AS x FROM ${table} WHERE id = ?`).bind(input.ownerId).first())) throw new NotFoundError(`${input.ownerType} not found`);
  const existing = await db.prepare(`SELECT id FROM notes WHERE ${col} = ?`).bind(input.ownerId).first<{ id: number }>();
  if (!body.trim()) {
    if (existing) await db.prepare("DELETE FROM notes WHERE id = ?").bind(existing.id).run();
    return null;
  }
  if (existing) await db.prepare("UPDATE notes SET body = ? WHERE id = ?").bind(body, existing.id).run();
  else await db.prepare(`INSERT INTO notes (${col}, body) VALUES (?, ?)`).bind(input.ownerId, body).run();
  return getNote(db, input.ownerType, input.ownerId);
}

export async function getNote(db: D1Database, ownerType: Note["ownerType"], ownerId: number): Promise<Note | null> {
  const col = COL[ownerType];
  const r = await db.prepare(`SELECT id, body FROM notes WHERE ${col} = ?`).bind(ownerId).first<{ id: number; body: string }>();
  return r ? { id: r.id, ownerType, ownerId, body: r.body } : null;
}

/** A topic with its items and its note, in one call. */
export async function getTopic(db: D1Database, id: number) {
  const topic = await db.prepare("SELECT id, kind, title FROM topics WHERE id = ?").bind(id).first<Topic>();
  if (!topic) throw new NotFoundError("topic not found");
  const { results } = await db.prepare("SELECT * FROM library_items WHERE topic_id = ? ORDER BY position, id").bind(id).all<ItemRow>();
  const items = results.map(toItem);
  return { topic, items, note: await getNote(db, "topic", id), progress: topicProgress(items) };
}
