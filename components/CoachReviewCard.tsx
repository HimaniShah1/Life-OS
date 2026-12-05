import type { CoachReview } from "@/lib/db/coachReviews";

/** The coach's verdict: headline, the plain truth, then one order. */
export default function CoachReviewCard({ review }: { review: CoachReview }) {
  return (
    <section className="rounded-2xl border border-text bg-surface p-s2">
      <p className="eyebrow">{review.kind === "week" ? "Your week, honestly" : "Your month, honestly"}</p>
      <h2 className="mt-1 text-xl font-semibold">{review.headline}</h2>
      {review.body && <p className="mt-2 text-[15px] leading-relaxed">{review.body}</p>}
      <p className="mt-2 text-[15px] font-semibold">{review.order}</p>
    </section>
  );
}
