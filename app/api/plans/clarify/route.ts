import { planInputSchema } from "@/lib/api/schemas";
import { parseBody } from "@/lib/api/validate";
import { respond } from "@/lib/db/http";
import { runJson } from "@/lib/ai/workers";
import { CLARIFY_SCHEMA, clarifySystem, clarifyUser, parseQuestions } from "@/lib/planning/ai";

/** Questions the planner needs answered first. Any failure means no questions, so the flow never blocks on AI. */
export const POST = (req: Request) =>
  respond(async () => {
    const input = await parseBody(req, planInputSchema);
    try {
      return { questions: parseQuestions(await runJson(clarifySystem(), clarifyUser(input), CLARIFY_SCHEMA, 400)) };
    } catch (e) {
      console.error("clarify failed", e);
      return { questions: [] };
    }
  });
