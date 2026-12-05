import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { CLIENT_OPTIONS, templateReview, writeReview } from "@/lib/coach/review";
import type { ReviewFacts } from "@/lib/domain/patterns";

const facts: ReviewFacts = {
  kind: "week",
  periodStart: "2026-12-07",
  score: { committed: 7, kept: 3 },
  nextLimit: 4,
  weekScores: [{ weekStart: "2026-12-07", committed: 7, kept: 3 }],
  facts: [
    { key: "deadline_at_risk", text: "Trek ready is 40 points behind and ends in 14 days.", order: "Next week: Trek ready first, before anything else.", numbers: {} },
    { key: "goal_hopping", text: "Added 2 goals and finished 0 in the last 28 days.", order: "Next week: no new goals. Finish what's already open.", numbers: {} },
  ],
};

/** A stand-in for the SDK client: returns or throws whatever the test hands it, and counts calls. */
function fakeClient(result: () => unknown) {
  const calls: unknown[] = [];
  const client = { messages: { create: async (body: unknown) => { calls.push(body); return result(); } } } as unknown as Anthropic;
  return { client, calls };
}
const reply = (text: string, stop_reason = "end_turn") => ({ stop_reason, content: [{ type: "text", text }] });

describe("templateReview", () => {
  it("writes the headline from the score, the body from the facts and the order from the worst fact", () => {
    const r = templateReview(facts);
    expect(r.headline).toBe("Week of 7 Dec. Kept 3 of 7.");
    expect(r.body).toBe("You kept 3 of 7 promises, 43%. Trek ready is 40 points behind and ends in 14 days. Added 2 goals and finished 0 in the last 28 days.");
    expect(r.order).toBe("Next week: Trek ready first, before anything else.");
  });
  it("names the month for a month review", () => {
    expect(templateReview({ ...facts, kind: "month", periodStart: "2026-12-01", facts: [] }).headline).toBe("December. Kept 3 of 7.");
  });
  it("states the score plainly and orders next week's limit when no pattern fired", () => {
    const r = templateReview({ ...facts, score: { committed: 7, kept: 1 }, nextLimit: 2, facts: [] });
    expect(r.body).toBe("You kept 1 of 7 promises, 14%.");
    expect(r.order).toBe("Next week you have 2. Keep both.");
  });
  it("still gives one order with no facts and no next limit", () => {
    expect(templateReview({ ...facts, kind: "month", nextLimit: null, facts: [] }).order).toBe("Keep every promise next week to earn more.");
  });
});

describe("writeReview", () => {
  it("uses Claude's words when the reply is well formed", async () => {
    const { client, calls } = fakeClient(() => reply(JSON.stringify({ headline: "H", body: "B", order: "O" })));
    expect(await writeReview(facts, "key", client)).toEqual({ headline: "H", body: "B", order: "O", source: "ai" });
    expect(JSON.stringify(calls[0])).toContain("claude-opus-5-5");
  });
  it("falls back to the template on a refusal", async () => {
    const { client } = fakeClient(() => reply("", "refusal"));
    expect((await writeReview(facts, "key", client)).source).toBe("template");
  });
  it("falls back to the template on a reply that isn't JSON", async () => {
    const { client } = fakeClient(() => reply("not json"));
    expect((await writeReview(facts, "key", client)).source).toBe("template");
  });
  it("falls back to the template on an API error", async () => {
    const { client } = fakeClient(() => { throw new Anthropic.RateLimitError(429, undefined, "slow down", new Headers()); });
    expect((await writeReview(facts, "key", client)).source).toBe("template");
  });
  it("never calls Claude without a key", async () => {
    const { client, calls } = fakeClient(() => reply("{}"));
    expect((await writeReview(facts, undefined, client)).source).toBe("template");
    expect(calls).toHaveLength(0);
  });
});

describe("the call can't stall a page", () => {
  it("times out after 15 seconds and retries at most once", () => expect(CLIENT_OPTIONS).toEqual({ timeout: 15_000, maxRetries: 1 }));
});
