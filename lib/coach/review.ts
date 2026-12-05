import Anthropic from "@anthropic-ai/sdk";
import { label } from "@/lib/domain/dates";
import type { ReviewFacts } from "@/lib/domain/patterns";

export interface ReviewText { headline: string; body: string; order: string }
export type WrittenReview = ReviewText & { source: "ai" | "template" };

const MODEL = "claude-opus-5-5";
/** A review is never worth a stalled page: give up after 15 s and one retry, then the template is used. */
export const CLIENT_OPTIONS = { timeout: 15_000, maxRetries: 1 };
const DEFAULT_ORDER = "Keep every promise next week to earn more.";

const monthName = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleString("en-IN", { month: "long", timeZone: "UTC" });

function headlineFor(f: ReviewFacts): string {
  const period = f.kind === "week" ? `Week of ${label(f.periodStart)}` : monthName(f.periodStart);
  return `${period}. Kept ${f.score.kept} of ${f.score.committed}.`;
}

/** The review written from the facts alone, with no AI. Used without a key or when Claude can't answer. */
export function templateReview(f: ReviewFacts): ReviewText {
  const { kept, committed } = f.score;
  const scoreLine = committed > 0 ? `You kept ${kept} of ${committed} promises, ${Math.round((kept / committed) * 100)}%.` : "You made no promises.";
  const keepAll = (n: number) => `Next week you have ${n}. Keep ${n === 1 ? "it" : n === 2 ? "both" : `all ${n}`}.`;
  return {
    headline: headlineFor(f),
    body: [scoreLine, ...f.facts.slice(0, 3).map((x) => x.text)].join(" "),
    order: f.facts[0]?.order ?? (f.nextLimit != null ? keepAll(f.nextLimit) : DEFAULT_ORDER),
  };
}

const SCHEMA = {
  type: "object",
  properties: { headline: { type: "string" }, body: { type: "string" }, order: { type: "string" } },
  required: ["headline", "body", "order"],
  additionalProperties: false,
} as const;

// Fixed text, so it never changes between calls.
const SYSTEM = `You are Himani's accountability coach. You write her weekly or monthly review from facts the app has already computed.

Rules:
- State only what the facts JSON says. Never add a number, a goal or an event that is not in it.
- Lead with the first fact: it is the worst pattern. Cover at most three facts.
- headline: the period and the score, e.g. "Week of 1 Dec. Kept 3 of 7."
- body: 2 to 5 short, plain, blunt sentences. Name the pattern for what it is.
- order: exactly one instruction for the next period. Concrete and checkable.
- No insults, no shaming, no praise to soften it, no therapy language, no exclamation marks.

The tone she approved:
headline: Week of 1–7 Dec. Kept 3 of 7.
body: You added 2 new goals this week and finished none of the 5 you already had. That's the third week in a row you've started more than you've finished. You're half-building everything. The trek is about 3 weeks away and you did 1 of 3 walks.
order: Next week: no new goals. Trek walks first, then two other tasks you choose. Nothing else.`;

function parse(text: string): ReviewText | null {
  try {
    const o = JSON.parse(text) as Record<string, unknown>;
    const pick = (k: string) => (typeof o[k] === "string" ? (o[k] as string).trim() : "");
    const r = { headline: pick("headline"), body: pick("body"), order: pick("order") };
    return r.headline && r.body && r.order ? r : null;
  } catch {
    return null;
  }
}

/** Asks Claude to word the facts. Any problem (no key, a refusal, a bad reply, an API error) gives the template. */
export async function writeReview(f: ReviewFacts, apiKey: string | undefined, client?: Anthropic): Promise<WrittenReview> {
  const fallback = (): WrittenReview => ({ ...templateReview(f), source: "template" });
  if (!apiKey) return fallback();
  const c = client ?? new Anthropic({ apiKey, ...CLIENT_OPTIONS });
  try {
    const res = await c.messages.create({
      model: MODEL,
      max_tokens: 2000,
      cache_control: { type: "ephemeral" },
      system: SYSTEM,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content: `Write the ${f.kind} review from these facts:\n${JSON.stringify(f)}` }],
    });
    if (res.stop_reason === "refusal") return fallback();
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    const r = parse(text);
    return r ? { ...r, source: "ai" } : fallback();
  } catch {
    // Rate limits, a rejected key, the network: the review page must never fail because of the words.
    return fallback();
  }
}
