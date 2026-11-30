import { planInputSchema } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { respond } from "@/lib/db/http";
import { runJson } from "@/lib/ai/workers";
import { PLAN_SCHEMA, parsePlan, planSystem, planUser } from "@/lib/planning/ai";

/**
 * An AI plan, validated. A failed or unusable answer is retried once. If it still fails the route says so,
 * so the person can retry or pick the basic template on purpose, never a wrong-shaped plan handed over silently.
 */
export const POST = (req: Request) =>
  respond(async () => {
    const input = await parseBody(req, planInputSchema);
    let last: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return { source: "ai", plan: parsePlan(await runJson(planSystem(), planUser(input), PLAN_SCHEMA, 1400), input) };
      } catch (e) {
        last = e;
        console.error(`AI plan attempt ${attempt + 1} failed`, e);
      }
    }
    return { source: "unavailable", error: last instanceof Error ? last.message : "The planner could not answer." };
  });
