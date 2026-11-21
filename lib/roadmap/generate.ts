import Anthropic from "@anthropic-ai/sdk";
import { LIBRARY_KINDS, type LibraryKind } from "@/lib/domain/library";
import { ValidationError } from "@/lib/db/errors";
import { vetLink } from "./checkLinks";

export interface RoadmapStep {
  title: string;
  kind: LibraryKind;
  url?: string;
  linkStatus?: "verified" | "unverified";
}

/** Extends ValidationError so the route returns its plain message to the user. */
export class RoadmapError extends ValidationError {}

const MODEL = "claude-opus-5-5";

const SCHEMA = {
  type: "object",
  properties: {
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          kind: { type: "string", enum: [...LIBRARY_KINDS] },
          url: { type: "string" },
        },
        required: ["title", "kind"],
        additionalProperties: false,
      },
    },
  },
  required: ["steps"],
  additionalProperties: false,
} as const;

const PROMPT = (topic: string) =>
  `Make a learning roadmap for the topic: "${topic}".
Give 6 to 12 ordered steps, from first contact to confident use. Each step is one concrete thing to do.
Mark each step's kind: learn (study or practise), watch (a talk or course), read (a book or article), or do (build or try something).
Add a url only when you are sure it is a real, stable page (official docs, well known books, publisher pages). Leave url out when unsure. Never invent a url.
Titles are short and plain. No hype, no numbering in the title.`;

/** Parses the model's JSON and keeps only well formed steps. */
export function parseSteps(text: string): RoadmapStep[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new RoadmapError("The roadmap came back in a shape I could not read. Try again.");
  }
  const raw = (data as { steps?: unknown })?.steps;
  if (!Array.isArray(raw)) throw new RoadmapError("The roadmap came back empty. Try again.");
  const steps: RoadmapStep[] = [];
  for (const s of raw.slice(0, 20)) {
    const o = s as Record<string, unknown>;
    const title = typeof o?.title === "string" ? o.title.trim().slice(0, 200) : "";
    const kind = LIBRARY_KINDS.includes(o?.kind as LibraryKind) ? (o.kind as LibraryKind) : "learn";
    if (!title) continue;
    steps.push({ title, kind, url: typeof o.url === "string" && o.url ? o.url : undefined });
  }
  if (!steps.length) throw new RoadmapError("The roadmap came back empty. Try again.");
  return steps;
}

/** Checks every link on the server. Dead links are dropped, uncheckable ones are kept and marked. */
export async function vetSteps(steps: RoadmapStep[], fetchFn: typeof fetch = fetch): Promise<RoadmapStep[]> {
  return Promise.all(
    steps.map(async (s) => {
      if (!s.url) return { title: s.title, kind: s.kind };
      const v = await vetLink(s.url, fetchFn);
      return v ? { title: s.title, kind: s.kind, url: v.url, linkStatus: v.status } : { title: s.title, kind: s.kind };
    }),
  );
}

export async function generateRoadmap(topic: string, apiKey: string | undefined): Promise<{ steps: RoadmapStep[] }> {
  if (!apiKey) throw new RoadmapError("The roadmap helper is not set up yet. Add ANTHROPIC_API_KEY to the Worker secrets.");
  const t = topic.trim().slice(0, 120);
  if (!t) throw new RoadmapError("The topic needs a name first.");
  const client = new Anthropic({ apiKey });
  let text = "";
  try {
    const res = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA as unknown as Record<string, unknown> } },
      messages: [{ role: "user", content: PROMPT(t) }],
    });
    if (res.stop_reason === "refusal") throw new RoadmapError("The roadmap helper declined that topic. Try wording it differently.");
    text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  } catch (e) {
    if (e instanceof RoadmapError) throw e;
    if (e instanceof Anthropic.RateLimitError) throw new RoadmapError("The roadmap helper is busy. Try again in a minute.");
    if (e instanceof Anthropic.AuthenticationError) throw new RoadmapError("The Anthropic key was rejected. Check ANTHROPIC_API_KEY.");
    throw new RoadmapError("The roadmap helper could not be reached. Try again.");
  }
  return { steps: await vetSteps(parseSteps(text)) };
}
