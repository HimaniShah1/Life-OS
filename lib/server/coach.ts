import { getCloudflareContext } from "@opennextjs/cloudflare";
import type { D1Database } from "@cloudflare/workers-types";
import { latestReviews as latest, type CoachReview } from "@/lib/db/coachReviews";

/** The Worker's Anthropic key, if set. Without it the coach writes from the template. */
const apiKey = () => (getCloudflareContext().env as unknown as { ANTHROPIC_API_KEY?: string }).ANTHROPIC_API_KEY;

export function latestReviews(db: D1Database, today: string): Promise<{ week: CoachReview | null; month: CoachReview | null }> {
  return latest(db, today, apiKey());
}
