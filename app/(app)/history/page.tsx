import Link from "next/link";
import { getDb } from "@/lib/db";
import { listActivity, type ActivityKind } from "@/lib/db/activity";
import { listReviews } from "@/lib/db/coachReviews";
import CoachReviewCard from "@/components/CoachReviewCard";
import { addDays, label } from "@/lib/domain/dates";
import { formatDuration, longDate } from "@/lib/domain/format";
import { getToday } from "@/lib/today";

const MARK: Record<ActivityKind, string> = { completed: "✓", reopened: "↺", carried: "→", dropped: "✕", skipped: "–", started: "▶" };
const VERB: Record<ActivityKind, string> = { completed: "", reopened: "Reopened: ", carried: "Carried: ", dropped: "Dropped: ", skipped: "Skipped: ", started: "Started: " };

/** Only what happened. Every line is a recorded event, so nothing here can be invented. */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days } = await searchParams;
  const span = [30, 90, 365].includes(Number(days)) ? Number(days) : 30;
  const today = await getToday();
  const events = (await listActivity(getDb(), { fromDay: addDays(today, -span), limit: 500 })).filter((e) => e.kind !== "started");
  const reviews = await listReviews(getDb());
  const byDay = new Map<string, typeof events>();
  for (const e of events) byDay.set(e.day, [...(byDay.get(e.day) ?? []), e]);

  return (
    <main className="mx-auto max-w-2xl space-y-s3 p-s2 md:p-s4">
      <header className="space-y-1">
        <p className="eyebrow">What actually happened</p>
        <h1 className="text-4xl">History</h1>
        <p className="flex gap-s2 text-sm text-muted">
          {[30, 90, 365].map((d) => <Link key={d} href={`/history?days=${d}`} className={span === d ? "font-medium text-text underline underline-offset-4" : ""}>{d === 365 ? "Year" : `${d} days`}</Link>)}
        </p>
      </header>
      {reviews.length > 0 && (
        <details className="border-t border-border pt-s2">
          <summary className="cursor-pointer text-xl">Coach reviews <span className="font-sans text-sm text-muted">{reviews.length}</span></summary>
          <div className="mt-s2 space-y-s2">{reviews.map((r) => <CoachReviewCard key={`${r.kind}:${r.periodStart}`} review={r} />)}</div>
        </details>
      )}
      {events.length === 0 ? (
        <p className="border-t border-border pt-s3 text-sm text-muted">Nothing recorded yet. Finish a task and it shows up here.</p>
      ) : (
        [...byDay.entries()].map(([day, list]) => (
          <section key={day} className="border-t border-border pt-s2">
            <h2 className="text-xl">{label(day)} <span className="font-sans text-sm text-muted">{longDate(day).split(",")[0]}</span></h2>
            <ul className="divide-y divide-border">
              {list.map((e) => (
                <li key={e.id} className="flex items-center gap-3 py-2.5 text-[15px]">
                  <span className="w-4 shrink-0 text-center text-muted" aria-hidden>{MARK[e.kind]}</span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="sr-only">{e.kind}: </span>
                    {VERB[e.kind]}{e.goalId ? <Link href={`/goals/${e.goalId}`}>{e.title}</Link> : e.title}
                  </span>
                  <span className="text-xs tabular-nums text-muted">
                    {e.kind === "carried" && e.minutes > 0 ? `${formatDuration(e.minutes)} left` : e.kind === "completed" && e.minutes > 0 ? formatDuration(e.minutes) : ""}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}
