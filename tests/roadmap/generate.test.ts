import { describe, expect, it } from "vitest";
import { generateRoadmap, parseSteps, RoadmapError, vetSteps } from "@/lib/roadmap/generate";

describe("roadmap parsing", () => {
  it("keeps well formed steps, defaults a bad kind to learn, drops blank titles", () => {
    const steps = parseSteps(JSON.stringify({ steps: [
      { title: " Read the docs ", kind: "read", url: "https://a.com" },
      { title: "Build one", kind: "weird" },
      { title: "  ", kind: "do" },
    ] }));
    expect(steps).toEqual([
      { title: "Read the docs", kind: "read", url: "https://a.com" },
      { title: "Build one", kind: "learn", url: undefined },
    ]);
  });
  it("rejects junk and empty output with a plain message", () => {
    expect(() => parseSteps("not json")).toThrow(RoadmapError);
    expect(() => parseSteps(JSON.stringify({ steps: [] }))).toThrow(RoadmapError);
    expect(() => parseSteps(JSON.stringify({}))).toThrow(RoadmapError);
  });
  it("needs a key and a topic", async () => {
    await expect(generateRoadmap("Rust", undefined)).rejects.toThrow(/ANTHROPIC_API_KEY/);
    await expect(generateRoadmap("  ", "k")).rejects.toThrow(RoadmapError);
  });
});

describe("vetSteps", () => {
  it("drops dead links, marks uncheckable ones, verifies good ones, never touches steps without links", async () => {
    const status: Record<string, number> = { "https://good.com/": 200, "https://dead.com/": 404, "https://blocked.com/": 403 };
    const f = (async (u: string) => new Response("", { status: status[u] ?? 500 })) as unknown as typeof fetch;
    const out = await vetSteps(
      [
        { title: "a", kind: "read", url: "https://good.com" },
        { title: "b", kind: "read", url: "https://dead.com" },
        { title: "c", kind: "watch", url: "https://blocked.com" },
        { title: "d", kind: "do" },
        { title: "e", kind: "do", url: "javascript:alert(1)" },
      ],
      f,
    );
    expect(out).toEqual([
      { title: "a", kind: "read", url: "https://good.com/", linkStatus: "verified" },
      { title: "b", kind: "read" },
      { title: "c", kind: "watch", url: "https://blocked.com/", linkStatus: "unverified" },
      { title: "d", kind: "do" },
      { title: "e", kind: "do" },
    ]);
  });
});
