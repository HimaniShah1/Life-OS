import { describe, expect, it } from "vitest";
import { clampView, cropRect, frameFor, outputSize } from "@/lib/photos/crop";

const F = { w: 400, h: 500 }; // 4:5

describe("crop maths", () => {
  it("at zoom 1 and centred, the crop is the largest 4:5 area, centred", () => {
    const r = cropRect(2000, 1000, F, { zoom: 1, x: 0, y: 0 });
    expect(r.sh).toBeCloseTo(1000);
    expect(r.sw).toBeCloseTo(800);
    expect(r.sx).toBeCloseTo(600); // centred in a 2000 wide image
    expect(r.sy).toBeCloseTo(0);
  });

  it("zooming in shrinks the crop area", () => {
    const a = cropRect(2000, 1000, F, { zoom: 1, x: 0, y: 0 });
    const b = cropRect(2000, 1000, F, { zoom: 2, x: 0, y: 0 });
    expect(b.sw).toBeCloseTo(a.sw / 2);
  });

  it("panning moves the crop and can never leave a gap", () => {
    const c = clampView(2000, 1000, F, { zoom: 1, x: 99999, y: 99999 });
    const r = cropRect(2000, 1000, F, c);
    expect(r.sx).toBeGreaterThanOrEqual(-0.001);
    expect(r.sx + r.sw).toBeLessThanOrEqual(2000.001);
    expect(r.sy).toBeGreaterThanOrEqual(-0.001);
    expect(r.sy + r.sh).toBeLessThanOrEqual(1000.001);
  });

  it("dragging right shows more of the left of the photo", () => {
    const mid = cropRect(2000, 1000, F, { zoom: 1, x: 0, y: 0 });
    const right = cropRect(2000, 1000, F, { zoom: 1, x: 100, y: 0 });
    expect(right.sx).toBeLessThan(mid.sx);
  });

  it("caps the long edge at 2000 and never upscales", () => {
    expect(outputSize({ sx: 0, sy: 0, sw: 4000, sh: 5000 })).toEqual({ width: 1600, height: 2000 });
    expect(outputSize({ sx: 0, sy: 0, sw: 400, sh: 500 })).toEqual({ width: 400, height: 500 });
  });

  it("fits a frame of each aspect inside a box", () => {
    expect(frameFor("square", 300, 500)).toEqual({ w: 300, h: 300 });
    expect(frameFor("portrait", 400, 300)).toEqual({ w: 240, h: 300 });
    expect(frameFor("landscape", 320, 600)).toEqual({ w: 320, h: 180 });
  });
});
