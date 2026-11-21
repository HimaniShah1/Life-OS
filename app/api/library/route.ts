import { getDb } from "@/lib/db";
import { readJson, respond } from "@/lib/db/http";
import { addItem, createTopic, listItems, listTopics } from "@/lib/db/library";
import { ValidationError } from "@/lib/db/errors";
import type { LibraryKind } from "@/lib/domain/library";

export const GET = (req: Request) =>
  respond(async () => {
    const kind = new URL(req.url).searchParams.get("kind") as LibraryKind;
    return { topics: await listTopics(getDb(), kind), items: await listItems(getDb(), kind) };
  });

/** Body: { type: "topic", kind, name } or { type: "item", kind, topicId?, title, url? }. */
export const POST = (req: Request) =>
  respond(async () => {
    const b = await readJson(req);
    if (b.type === "topic") return createTopic(getDb(), String(b.name ?? ""), b.kind as LibraryKind);
    if (b.type === "item")
      return addItem(getDb(), {
        kind: b.kind as LibraryKind,
        topicId: b.topicId == null ? null : Number(b.topicId),
        title: String(b.title ?? ""),
        url: b.url == null ? undefined : String(b.url),
        clientOpId: typeof b.clientOpId === "string" ? b.clientOpId : undefined,
      });
    throw new ValidationError("type must be topic or item");
  }, 201);
