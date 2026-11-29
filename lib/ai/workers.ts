import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Free tier friendly, supports JSON mode (checked against Cloudflare's JSON mode docs). Swap here to change the model. */
export const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

interface AiBinding { run(model: string, input: unknown): Promise<unknown> }

/** Runs one JSON-mode call. Throws on any failure so callers can fall back to the template plan. */
export async function runJson(system: string, user: string, schema: object, maxTokens = 1800): Promise<unknown> {
  const ai = (getCloudflareContext().env as unknown as { AI?: AiBinding }).AI;
  if (!ai) throw new Error("AI binding missing");
  const out = (await ai.run(MODEL, {
    messages: [{ role: "system", content: system }, { role: "user", content: user }],
    response_format: { type: "json_schema", json_schema: schema },
    max_tokens: maxTokens,
    temperature: 0.3,
  })) as { response?: unknown } | null;
  const r = out?.response;
  if (typeof r === "string") return JSON.parse(r);
  if (r && typeof r === "object") return r;
  throw new Error("empty AI response");
}
