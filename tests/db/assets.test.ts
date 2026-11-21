import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createGoal, getGoal } from "@/lib/db/goals";
import { createImageRecord, deleteImageRecord, getBindings, imageUsage, listImages, setBinding } from "@/lib/db/images";
import { createLifeArea, listLifeAreas, removeLifeArea, reorderLifeAreas, updateLifeArea } from "@/lib/db/lifeareas";
import { ValidationError } from "@/lib/db/errors";
import { getImageFile, putImageFile, readUpload, type PhotoEnv } from "@/lib/photos/store";

const e = env as unknown as PhotoEnv;
const db = e.DB;

const webp = (extra = 16, fill = 1) => {
  const b = new Uint8Array(12 + extra);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  for (let i = 12; i < b.length; i++) b[i] = (i * fill) % 251;
  return b;
};
const form = (data: BlobPart) => {
  const fd = new FormData();
  fd.set("file", new File([data], "x"));
  return new Request("http://x", { method: "POST", body: fd });
};

beforeEach(async () => {
  await db.prepare("DELETE FROM goals").run();
  await db.prepare("DELETE FROM images").run();
  await db.prepare("DELETE FROM life_areas").run();
  await db.prepare("DELETE FROM image_bindings").run();
  const { objects } = await e.PHOTOS.list();
  for (const o of objects) await e.PHOTOS.delete(o.key);
});

describe("images", () => {
  it("stores a cropped image and serves it back by id", async () => {
    const rec = await createImageRecord(db, { name: "Career", aspect: "portrait" });
    expect((await getImageFile(e, rec.id)).status).toBe(404);
    await putImageFile(e, rec.id, webp(), "image/webp");
    const got = await getImageFile(e, rec.id);
    expect(got.status).toBe(200);
    expect(new Uint8Array(await got.arrayBuffer())).toEqual(webp());
  });

  it("replacing the file keeps the id and bumps updatedAt, so every reference follows", async () => {
    const rec = await createImageRecord(db, { name: "Career" });
    const first = await putImageFile(e, rec.id, webp(16, 1), "image/webp");
    await db.prepare("UPDATE images SET updated_at = '2020-01-01 00:00:00' WHERE id = ?").bind(rec.id).run();
    const second = await putImageFile(e, rec.id, webp(32, 3), "image/webp", "landscape");
    expect(second.id).toBe(first.id);
    expect(second.updatedAt).not.toBe("2020-01-01 00:00:00");
    expect(second.aspect).toBe("landscape");
    expect((await getImageFile(e, rec.id)).headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await (await getImageFile(e, rec.id)).arrayBuffer())).toEqual(webp(32, 3));
  });

  it("rejects a non-image and a fake image with 415", async () => {
    const a = await readUpload(form("hello"));
    expect(a instanceof Response && a.status).toBe(415);
    const heic = await readUpload(form(new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])));
    expect(heic instanceof Response && heic.status).toBe(415);
    const ok = await readUpload(form(webp()));
    expect(ok instanceof Response).toBe(false);
  });

  it("deleting an image leaves goals, areas and tiles with no image, never a broken reference", async () => {
    const rec = await createImageRecord(db, { name: "Shared" });
    const area = await createLifeArea(db, { name: "Career", imageId: rec.id });
    const g = await createGoal(db, { horizon: "week", title: "t", startDate: "2026-11-16", endDate: "2026-11-22", imageId: rec.id, lifeAreaId: area.id });
    await setBinding(db, "hero", rec.id);
    expect(await imageUsage(db, rec.id)).toEqual({ goals: 1, areas: 1, bindings: 1 });
    await deleteImageRecord(db, rec.id);
    expect((await getGoal(db, g.id))!.imageId).toBeNull();
    expect((await listLifeAreas(db))[0].imageId).toBeNull();
    expect((await getBindings(db)).hero).toBeNull();
    expect(await listImages(db)).toHaveLength(0);
  });

  it("an image shared by several goals is one row, so changing it changes all of them", async () => {
    const rec = await createImageRecord(db, { name: "Shared" });
    const a = await createGoal(db, { horizon: "week", title: "a", startDate: "2026-11-16", endDate: "2026-11-22", imageId: rec.id });
    const b = await createGoal(db, { horizon: "week", title: "b", startDate: "2026-11-16", endDate: "2026-11-22", imageId: rec.id });
    await putImageFile(e, rec.id, webp(), "image/webp");
    expect((await getGoal(db, a.id))!.imageId).toBe(rec.id);
    expect((await getGoal(db, b.id))!.imageId).toBe(rec.id);
    expect((await imageUsage(db, rec.id)).goals).toBe(2);
  });

  it("binding keys are limited to the hero and the four library tiles", async () => {
    await expect(setBinding(db, "evil", null)).rejects.toThrow(ValidationError);
    await setBinding(db, "library:learn", null);
  });
});

describe("life areas", () => {
  it("are rows that can be added, renamed, reordered and hidden", async () => {
    const a = await createLifeArea(db, { name: "Career" });
    const b = await createLifeArea(db, { name: "Tennis", description: "Three times a week" });
    expect((await listLifeAreas(db)).map((x) => x.name)).toEqual(["Career", "Tennis"]);
    await updateLifeArea(db, a.id, { name: "Work" });
    await reorderLifeAreas(db, [b.id, a.id]);
    expect((await listLifeAreas(db)).map((x) => x.name)).toEqual(["Tennis", "Work"]);
    await updateLifeArea(db, b.id, { active: false });
    expect((await listLifeAreas(db)).map((x) => x.name)).toEqual(["Work"]);
    expect(await listLifeAreas(db, { includeInactive: true })).toHaveLength(2);
  });

  it("rejects a duplicate or empty name", async () => {
    await createLifeArea(db, { name: "Career" });
    await expect(createLifeArea(db, { name: "career" })).rejects.toThrow(/already exists/);
    await expect(createLifeArea(db, { name: "  " })).rejects.toThrow(ValidationError);
  });

  it("removing an area that goals use hides it, so those goals keep their area", async () => {
    const area = await createLifeArea(db, { name: "Career" });
    const g = await createGoal(db, { horizon: "week", title: "t", startDate: "2026-11-16", endDate: "2026-11-22", lifeAreaId: area.id });
    expect(await removeLifeArea(db, area.id)).toBe("archived");
    expect((await getGoal(db, g.id))!.lifeAreaId).toBe(area.id);
    const empty = await createLifeArea(db, { name: "Empty" });
    expect(await removeLifeArea(db, empty.id)).toBe("deleted");
  });
});
