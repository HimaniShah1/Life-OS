import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { createImageRecord, deleteImageRecord, getVariantKey, listFileKeys } from "@/lib/db/images";
import { getImageFile, putImageFile, putImageShapes, readImageUpload, type PhotoEnv } from "@/lib/photos/store";

const e = env as unknown as PhotoEnv;
const db = e.DB;

const webp = (fill: number) => {
  const b = new Uint8Array(28);
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  for (let i = 12; i < b.length; i++) b[i] = (i * fill) % 251;
  return b;
};
const bytesOf = async (r: Response) => new Uint8Array(await r.arrayBuffer());
const f = (b: Uint8Array) => ({ bytes: b, type: "image/webp" });

beforeEach(async () => {
  await db.prepare("DELETE FROM images").run();
  const { objects } = await e.PHOTOS.list();
  for (const o of objects) await e.PHOTOS.delete(o.key);
});

describe("per-shape framing", () => {
  it("serves each shape its own file", async () => {
    const rec = await createImageRecord(db, { name: "Tennis" });
    await putImageShapes(e, rec.id, { portrait: f(webp(1)), landscape: f(webp(2)), square: f(webp(3)) });
    expect(await bytesOf(await getImageFile(e, rec.id, "portrait"))).toEqual(webp(1));
    expect(await bytesOf(await getImageFile(e, rec.id, "landscape"))).toEqual(webp(2));
    expect(await bytesOf(await getImageFile(e, rec.id, "square"))).toEqual(webp(3));
  });

  it("changing one shape leaves the others alone", async () => {
    const rec = await createImageRecord(db, { name: "Tennis" });
    await putImageShapes(e, rec.id, { portrait: f(webp(1)), landscape: f(webp(2)), square: f(webp(3)) });
    await putImageShapes(e, rec.id, { landscape: f(webp(9)) });
    expect(await bytesOf(await getImageFile(e, rec.id, "landscape"))).toEqual(webp(9));
    expect(await bytesOf(await getImageFile(e, rec.id, "square"))).toEqual(webp(3));
    expect(await bytesOf(await getImageFile(e, rec.id, "portrait"))).toEqual(webp(1));
  });

  it("an older single-file image serves its file for every shape", async () => {
    const rec = await createImageRecord(db, { name: "Career" });
    await putImageFile(e, rec.id, webp(5), "image/webp");
    for (const s of ["portrait", "landscape", "square", undefined, "nonsense"]) {
      expect(await bytesOf(await getImageFile(e, rec.id, s))).toEqual(webp(5));
    }
  });

  it("a shape with no framing falls back to the base file", async () => {
    const rec = await createImageRecord(db, { name: "Tennis" });
    await putImageShapes(e, rec.id, { square: f(webp(3)) });
    expect(await getVariantKey(db, rec.id, "landscape")).toBeNull();
    expect(await bytesOf(await getImageFile(e, rec.id, "landscape"))).toEqual(webp(3));
  });

  it("replacing an older single-file image removes its old object", async () => {
    const rec = await createImageRecord(db, { name: "Career" });
    await putImageFile(e, rec.id, webp(5), "image/webp");
    expect(await e.PHOTOS.get(`images/${rec.id}.webp`)).not.toBeNull();
    await putImageShapes(e, rec.id, { portrait: f(webp(1)), landscape: f(webp(2)), square: f(webp(3)) });
    expect(await e.PHOTOS.get(`images/${rec.id}.webp`)).toBeNull();
  });

  it("lists every object behind an image so deleting cleans them all up", async () => {
    const rec = await createImageRecord(db, { name: "Tennis" });
    await putImageShapes(e, rec.id, { portrait: f(webp(1)), landscape: f(webp(2)), square: f(webp(3)) });
    const keys = await listFileKeys(db, rec.id);
    expect(keys.sort()).toEqual([`images/${rec.id}/landscape.webp`, `images/${rec.id}/portrait.webp`, `images/${rec.id}/square.webp`]);
    await deleteImageRecord(db, rec.id);
    expect(await getVariantKey(db, rec.id, "square")).toBeNull();
  });

  it("reads shape fields, and rejects a non-image in any shape", async () => {
    const fd = new FormData();
    fd.set("landscape", new File([webp(2)], "x"));
    fd.set("square", new File([webp(3)], "x"));
    const ok = await readImageUpload(new Request("http://x", { method: "POST", body: fd }));
    expect(ok instanceof Response).toBe(false);
    expect("shapes" in (ok as object) && Object.keys((ok as { shapes: object }).shapes).sort()).toEqual(["landscape", "square"]);

    const bad = new FormData();
    bad.set("landscape", new File(["hello"], "x"));
    expect(((await readImageUpload(new Request("http://x", { method: "POST", body: bad }))) as Response).status).toBe(415);
  });
});
