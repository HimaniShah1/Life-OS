import { describe, expect, it } from "vitest";
import { DEFAULT_QUOTES, QUOTE_MAX, parseQuotes, quoteIndex, timeLeft } from "@/lib/domain/quotes";

describe("quotes", () => {
  it("parses one per line and drops blanks", () => {
    expect(parseQuotes(" a \n\n b  c \n")).toEqual(["a", "b c"]);
  });
  it("picks the same quote all day and a different one the next", () => {
    const q = ["a", "b", "c"];
    expect(quoteIndex(q, "2026-11-22")).toBe(quoteIndex(q, "2026-11-22"));
    expect(quoteIndex(q, "2026-11-23")).toBe((quoteIndex(q, "2026-11-22") + 1) % 3);
    expect(quoteIndex([], "2026-11-22")).toBe(0);
  });
  it("counts days left in the year from the date", () => {
    expect(timeLeft("2026-12-31").year).toBe(1);
    expect(timeLeft("2026-12-01").year).toBe(31);
  });
  it("ships enough defaults for two months without a repeat, all within the limits", () => {
    expect(DEFAULT_QUOTES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(DEFAULT_QUOTES).size).toBe(DEFAULT_QUOTES.length);
    for (const q of DEFAULT_QUOTES) {
      expect(q.length).toBeLessThanOrEqual(QUOTE_MAX);
      expect(q).not.toMatch(/\u2014/);
    }
    const days = Array.from({ length: 60 }, (_, i) => quoteIndex(DEFAULT_QUOTES, `2026-11-${String(1 + (i % 28)).padStart(2, "0")}`));
    expect(new Set(days.slice(0, 28)).size).toBe(28);
  });
});
