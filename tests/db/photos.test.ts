import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { getPhoto, putPhoto, type PhotoEnv } from "@/lib/photos/store";
import { addCustomSlot, listSlots } from "@/lib/db/photos";
import { ValidationError } from "@/lib/db/errors";

const e = env as unknown as PhotoEnv;

const webp = (extra = 16) => {
  const b = new Uint8Array(12 + extra);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  for (let i = 12; i < b.length; i++) b[i] = i;
  return b;
};

const upload = (slot: string, data: BlobPart, type: string) => {
  const fd = new FormData();
  fd.set("file", new File([data], "x", { type }));
  return putPhoto(e, slot, new Request("http://x/api/photos/" + slot, { method: "PUT", body: fd }));
};

beforeEach(async () => {
  await e.DB.prepare("DELETE FROM photo_slots").run();
  const { objects } = await e.PHOTOS.list();
  for (const o of objects) await e.PHOTOS.delete(o.key);
});

describe("photo route", () => {
  it("GET of an empty slot returns 404", async () => {
    expect((await getPhoto(e, "career")).status).toBe(404);
  });

  it("GET of an unknown slot returns 404", async () => {
    expect((await getPhoto(e, "nope")).status).toBe(404);
  });

  it("PUT rejects a non-image with 415 and keeps the old photo", async () => {
    expect((await upload("career", webp(), "image/webp")).status).toBe(200);
    const res = await upload("career", "hello", "text/plain");
    expect(res.status).toBe(415);
    expect(((await res.json()) as { error: string }).error).toMatch(/image/i);
    const got = await getPhoto(e, "career");
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(webp());
  });

  it("PUT rejects a file that claims to be an image but is not (or is HEIC) with 415", async () => {
    expect((await upload("career", "not really a picture", "image/jpeg")).status).toBe(415);
    const heic = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63]);
    expect((await upload("career", heic, "image/heic")).status).toBe(415);
  });

  it("PUT rejects over 15 MB with 413", async () => {
    const big = new Uint8Array(15 * 1024 * 1024 + 1);
    big.set(webp(0));
    expect((await upload("career", big, "image/webp")).status).toBe(413);
    expect((await getPhoto(e, "career")).status).toBe(404);
  });

  it("PUT with no file returns 400, PUT to an unknown slot 404", async () => {
    const res = await putPhoto(e, "career", new Request("http://x", { method: "PUT", body: new FormData() }));
    expect(res.status).toBe(400);
    expect((await upload("nope", webp(), "image/webp")).status).toBe(404);
  });

  it("PUT then GET returns the same bytes, private cache header, and replaces on a second PUT", async () => {
    expect((await upload("career", webp(), "image/webp")).status).toBe(200);
    const got = await getPhoto(e, "career");
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/webp");
    expect(got.headers.get("cache-control")).toBe("private, max-age=300");
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(webp());
    await upload("career", webp(40), "image/webp");
    expect(new Uint8Array(await (await getPhoto(e, "career")).arrayBuffer())).toEqual(webp(40));
    const slots = await listSlots(e.DB);
    expect(slots.find((s) => s.slot === "career")?.hasPhoto).toBe(true);
    expect(slots.find((s) => s.slot === "coding")?.hasPhoto).toBe(false);
  });
});

describe("custom slots", () => {
  it("adds a custom slot, rejects duplicates and blanks", async () => {
    const s = await addCustomSlot(e.DB, "Side Quest");
    expect(s.slot).toBe("side-quest");
    expect(s.isCustom).toBe(true);
    await expect(addCustomSlot(e.DB, "side quest")).rejects.toThrow(ValidationError);
    await expect(addCustomSlot(e.DB, "   ")).rejects.toThrow(ValidationError);
    await expect(addCustomSlot(e.DB, "Career")).rejects.toThrow(ValidationError);
    expect((await upload("side-quest", webp(), "image/webp")).status).toBe(200);
  });
});
