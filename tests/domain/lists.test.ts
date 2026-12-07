import { describe, expect, it } from "vitest";
import { finishEstimate, parseList, todayItems } from "@/lib/domain/lists";

const TEXT = `1. Sliding Window: 3, 76, 209
2. Two Pointers: 11, 15

6. Hashing / Frequency Maps: 1, 347
11. Heap / Top K: 215, 347`;

describe("parseList", () => {
  it("reads topics and problem numbers in the order given", () => {
    expect(parseList(TEXT).slice(0, 4)).toEqual([
      { topic: "Sliding Window", number: 3 }, { topic: "Sliding Window", number: 76 },
      { topic: "Sliding Window", number: 209 }, { topic: "Two Pointers", number: 11 },
    ]);
  });
  it("counts a repeated problem once, where it first appears", () => {
    const items = parseList(TEXT);
    expect(items).toHaveLength(8);
    expect(items.filter((i) => i.number === 347)).toEqual([{ topic: "Hashing / Frequency Maps", number: 347 }]);
  });
  it("ignores lines that are not a topic with numbers", () => {
    expect(parseList("My plan\nGraphs: easy ones first\n- Trie: #208 211")).toEqual([{ topic: "Trie", number: 208 }, { topic: "Trie", number: 211 }]);
  });
});

describe("todayItems", () => {
  const items = [1, 2, 3, 4, 5].map((number) => ({ topic: "t", number, doneOn: number === 1 ? "2026-12-06" : null as string | null }));
  it("is the next unsolved problems, in order", () => {
    expect(todayItems(items, 3, "2026-12-07").map((i) => i.number)).toEqual([2, 3, 4]);
  });
  it("keeps today's solved ones in the list instead of pulling in more", () => {
    const after = items.map((i) => (i.number === 2 ? { ...i, doneOn: "2026-12-07" } : i));
    expect(todayItems(after, 3, "2026-12-07").map((i) => i.number)).toEqual([2, 3, 4]);
  });
});

describe("finishEstimate", () => {
  it("uses the plan until there is a week of results", () => {
    expect(finishEstimate({ remaining: 179, solved: 0, perWeek: 20, startedOn: "2026-12-07", today: "2026-12-07" })).toEqual({ date: "2027-02-07", basis: "plan" });
  });
  it("then uses the real pace", () => {
    expect(finishEstimate({ remaining: 100, solved: 14, perWeek: 20, startedOn: "2026-12-07", today: "2026-12-21" })).toEqual({ date: "2027-03-30", basis: "pace" });
  });
  it("has no date when everything is solved", () => {
    expect(finishEstimate({ remaining: 0, solved: 179, perWeek: 20, startedOn: "2026-12-07", today: "2027-01-01" })).toBeNull();
  });
});
