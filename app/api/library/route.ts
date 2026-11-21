import { z } from "zod";
import { parseBody } from "@/lib/api/validate";
import { getDb } from "@/lib/db";
import { respond } from "@/lib/db/http";
import { addItem, createTopic, listItems, listTopics } from "@/lib/db/library";
import { ITEM_STATUSES, LIBRARY_KINDS, type LibraryKind } from "@/lib/domain/library";
import { ValidationError } from "@/lib/db/errors";

export const GET = (req: Request) =>
  respond(async () => {
    const kind = new URL(req.url).searchParams.get("kind");
    if (!LIBRARY_KINDS.includes(kind as LibraryKind)) throw new ValidationError("kind must be learn, watch, read or do");
    return { topics: await listTopics(getDb(), kind as LibraryKind), items: await listItems(getDb(), kind as LibraryKind) };
  });

const kind = z.enum(LIBRARY_KINDS);
const body = z.discriminatedUnion("type", [
  z.object({ type: z.literal("topic"), kind, name: z.string().trim().min(1).max(120) }),
  z.object({
    type: z.literal("item"), kind, topicId: z.number().int().positive().nullable().optional(),
    title: z.string().trim().min(1).max(300), url: z.string().max(2000).optional(), status: z.enum(ITEM_STATUSES).optional(),
    clientOpId: z.string().min(1).max(100).optional(),
  }),
]);

export const POST = (req: Request) =>
  respond(async () => {
    const b = await parseBody(req, body);
    if (b.type === "topic") return createTopic(getDb(), b.name, b.kind);
    return addItem(getDb(), { kind: b.kind, topicId: b.topicId ?? null, title: b.title, url: b.url, status: b.status, clientOpId: b.clientOpId });
  }, 201);
