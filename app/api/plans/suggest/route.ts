import { planInputSchema } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { respond } from "@/lib/db/http";
import { runJson } from "@/lib/ai/workers";
import { PLAN_SCHEMA, parsePlan, planSystem, planUser } from "@/lib/planning/ai";
import { generatePlan } from "@/lib/planning/generate";

/** An AI plan, validated. If the AI is off, over its free limit or returns junk, the template plan comes back instead. */
export const POST = (req: Request) =>
  respond(async () => {
    const input = await parseBody(req, planInputSchema);
    try {
      return { source: "ai", plan: parsePlan(await runJson(planSystem(), planUser(input), PLAN_SCHEMA), input) };
    } catch (e) {
      console.error("AI plan failed, using template", e);
      return { source: "template", plan: { ...generatePlan(input), note: "" } };
    }
  });
