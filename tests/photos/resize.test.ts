import { describe, expect, it } from "vitest";
import { fitWithin } from "@/lib/photos/resize";
import { heroSlot } from "@/lib/domain/areas";

describe("fitWithin", () => {
  it("resizeImage caps the long edge at 2000", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 6000, 2000)).toEqual({ width: 1000, height: 2000 });
  });
  it("never upscales a small image", () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });
  it("never returns a zero edge", () => {
    expect(fitWithin(10000, 1, 2000)).toEqual({ width: 2000, height: 1 });
  });
});

describe("heroSlot", () => {
  it("heroSlot falls back vision then career then home", () => {
    expect(heroSlot(["career", "home", "vision"])).toBe("vision");
    expect(heroSlot(["home", "career"])).toBe("career");
    expect(heroSlot(["home", "fitness"])).toBe("home");
    expect(heroSlot(["fitness"])).toBeNull();
  });
});
