import { getCloudflareContext } from "@opennextjs/cloudflare";
import { getDb } from "@/lib/db";
import { NotFoundError, ValidationError } from "@/lib/db/errors";
import { readJson, respond } from "@/lib/db/http";
import { addItem } from "@/lib/db/library";
import { generateRoadmap } from "@/lib/roadmap/generate";
import { LIBRARY_KINDS, type LibraryKind } from "@/lib/domain/library";

const KIND_LABEL: Record<LibraryKind, string> = { learn: "Learn", watch: "Watch", read: "Read", do: "Do" };

/** Body: { topicId }. Once per topic. The steps become an editable checklist inside the topic. */
export const POST = (req: Request) =>
  respond(async () => {
      const db = getDb();
      const topicId = Number((await readJson(req)).topicId);
      if (!Number.isInteger(topicId) || topicId <= 0) throw new ValidationError("topicId is required");
      const topic = await db.prepare("SELECT id, kind, title, roadmap_at FROM topics WHERE id = ?").bind(topicId).first<{ id: number; kind: LibraryKind; title: string; roadmap_at: string | null }>();
      if (!topic) throw new NotFoundError("topic not found");
      if (topic.roadmap_at) throw new ValidationError("This topic already has a roadmap. Edit the checklist instead.");

      // Claim the topic first so a double tap cannot spend two requests.
      const claim = await db.prepare("UPDATE topics SET roadmap_at = datetime('now') WHERE id = ? AND roadmap_at IS NULL").bind(topicId).run();
      if (claim.meta.changes === 0) throw new ValidationError("This topic already has a roadmap. Edit the checklist instead.");
      try {
        const env = getCloudflareContext().env as unknown as { ANTHROPIC_API_KEY?: string };
        const { steps } = await generateRoadmap(topic.title, env.ANTHROPIC_API_KEY);
        for (const s of steps) {
          await addItem(db, {
            kind: LIBRARY_KINDS.includes(topic.kind) ? topic.kind : "learn",
            topicId,
            title: `${KIND_LABEL[s.kind]}: ${s.title}`,
            url: s.url,
            verificationStatus: s.linkStatus === "verified" ? "verified" : "pending",
          });
        }
        return { added: steps.length };
      } catch (e) {
        await db.prepare("UPDATE topics SET roadmap_at = NULL WHERE id = ?").bind(topicId).run(); // let them retry
        throw e;
      }
  });
