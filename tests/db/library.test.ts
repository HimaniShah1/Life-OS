import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { addItem, createTopic, getTopic, saveNote, setItemStatus, toggleItem, topicProgress, deleteTopic, setLinkVerification } from "@/lib/db/library";
import { createGoal } from "@/lib/db/goals";
import { ValidationError } from "@/lib/db/errors";

const db = (env as unknown as { DB: D1Database }).DB;

beforeEach(async () => {
  await db.prepare("DELETE FROM topics").run();
  await db.prepare("DELETE FROM library_items").run();
  await db.prepare("DELETE FROM notes").run();
  await db.prepare("DELETE FROM goals").run();
});

describe("library", () => {
  it("topicProgress counts done over total", () => {
    expect(topicProgress([{ status: "completed" }, { status: "want_to" }, { status: "completed" }])).toEqual({ done: 2, total: 3 });
    expect(topicProgress([])).toEqual({ done: 0, total: 0 });
  });

  it("toggle flips status and sets completed_at", async () => {
    const t = await createTopic(db, "System design");
    const i = await addItem(db, { kind: "learn", topicId: t.id, title: "Read chapter 1" });
    const on = await toggleItem(db, i.id);
    expect(on.status).toBe("completed");
    expect(on.completedAt).not.toBeNull();
    const off = await toggleItem(db, i.id);
    expect(off.status).toBe("want_to");
    expect(off.completedAt).toBeNull();
  });

  it("setting done twice is the same as once (safe to replay)", async () => {
    const i = await addItem(db, { kind: "watch", title: "A talk" });
    const a = await setItemStatus(db, i.id, "completed");
    const b = await setItemStatus(db, i.id, "completed");
    expect(b.completedAt).toBe(a.completedAt);
  });

  it("a note attaches to a topic and is returned with it", async () => {
    const t = await createTopic(db, "Rust");
    await addItem(db, { kind: "learn", topicId: t.id, title: "The Book" });
    await saveNote(db, { ownerType: "topic", ownerId: t.id, body: "Start with ownership" });
    const got = await getTopic(db, t.id);
    expect(got.note?.body).toBe("Start with ownership");
    expect(got.items).toHaveLength(1);
    expect(got.progress).toEqual({ done: 0, total: 1 });
  });

  it("saving a note again replaces it, and an empty body removes it", async () => {
    const g = await createGoal(db, { horizon: "week", title: "G", startDate: "2026-11-16", endDate: "2026-11-22" });
    await saveNote(db, { ownerType: "goal", ownerId: g.id, body: "one" });
    await saveNote(db, { ownerType: "goal", ownerId: g.id, body: "two" });
    expect((await db.prepare("SELECT COUNT(*) AS n FROM notes").first<{ n: number }>())!.n).toBe(1);
    expect(await saveNote(db, { ownerType: "goal", ownerId: g.id, body: "  " })).toBeNull();
    expect((await db.prepare("SELECT COUNT(*) AS n FROM notes").first<{ n: number }>())!.n).toBe(0);
  });

  it("a url without http or https is rejected", async () => {
    for (const url of ["javascript:alert(1)", "ftp://x.com/a", "example.com", "data:text/html,hi"]) {
      await expect(addItem(db, { kind: "read", title: "x", url })).rejects.toThrow(ValidationError);
    }
    const ok = await addItem(db, { kind: "read", title: "x", url: "https://example.com/a" });
    expect(ok.link).toBe("https://example.com/a");
  });

  it("rejects a blank title, a bad kind and a missing topic; deleting a topic removes its items and notes", async () => {
    await expect(addItem(db, { kind: "read", title: " " })).rejects.toThrow(ValidationError);
    await expect(addItem(db, { kind: "nope" as never, title: "x" })).rejects.toThrow(ValidationError);
    await expect(addItem(db, { kind: "learn", topicId: 999, title: "x" })).rejects.toThrow(ValidationError);
    const t = await createTopic(db, "T");
    await addItem(db, { kind: "learn", topicId: t.id, title: "i" });
    await saveNote(db, { ownerType: "topic", ownerId: t.id, body: "n" });
    await deleteTopic(db, t.id);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM library_items").first<{ n: number }>())!.n).toBe(0);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM notes").first<{ n: number }>())!.n).toBe(0);
  });

  it("the same client op id adds one item", async () => {
    const a = await addItem(db, { kind: "do", title: "Trek", clientOpId: "abc" });
    const b = await addItem(db, { kind: "do", title: "Trek", clientOpId: "abc" });
    expect(b.id).toBe(a.id);
  });
});

describe("library statuses and links", () => {
  it("has four states, and a dropped item stops counting toward the topic", async () => {
    const t = await createTopic(db, "Personal finance");
    const a = await addItem(db, { kind: "learn", topicId: t.id, title: "Emergency fund" });
    const b = await addItem(db, { kind: "learn", topicId: t.id, title: "Index funds" });
    await addItem(db, { kind: "learn", topicId: t.id, title: "Tax basics" });
    await setItemStatus(db, a.id, "completed");
    await setItemStatus(db, b.id, "dropped");
    const got = await getTopic(db, t.id);
    expect(got.progress).toEqual({ done: 1, total: 2 });
    expect((await setItemStatus(db, b.id, "in_progress")).status).toBe("in_progress");
    await expect(setItemStatus(db, a.id, "nope" as never)).rejects.toThrow(ValidationError);
  });

  it("a new link is unchecked until a server fetch or you verify it, and records its domain", async () => {
    const i = await addItem(db, { kind: "read", title: "Book", url: "https://www.example.com/a/b" });
    expect(i).toMatchObject({ domain: "example.com", verificationStatus: "pending", verifiedAt: null });
    const v = await setLinkVerification(db, i.id, "manually_verified");
    expect(v.verificationStatus).toBe("manually_verified");
    expect(v.verifiedAt).not.toBeNull();
    const failed = await setLinkVerification(db, i.id, "failed");
    expect(failed.verifiedAt).toBeNull();
  });

  it("an item with no link has no verification to set", async () => {
    const i = await addItem(db, { kind: "do", title: "Hike" });
    await expect(setLinkVerification(db, i.id, "verified")).rejects.toThrow(/not found/);
  });

  it("a verified link from the roadmap check keeps its verified time", async () => {
    const i = await addItem(db, { kind: "learn", title: "Video", url: "https://example.com/v", verificationStatus: "verified" });
    expect(i.verificationStatus).toBe("verified");
    expect(i.verifiedAt).not.toBeNull();
  });
});
