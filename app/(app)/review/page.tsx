import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import CarryOrDrop from "@/components/CarryOrDrop";
import ReviewNotes from "@/components/ReviewNotes";
import WeekPicker from "@/components/WeekPicker";
import CoachReviewCard from "@/components/CoachReviewCard";
import { getDb } from "@/lib/db";
import { ensureWeek, getWeekPlan, listCommitments, upcomingLimit } from "@/lib/db/commitments";
import { getReviewFor } from "@/lib/db/coachReviews";
import { latestReviews } from "@/lib/server/coach";
import { listGoals } from "@/lib/db/goals";
import { getReview } from "@/lib/db/reviews";
import { generateInstances } from "@/lib/db/recurrence";
import { getSettings } from "@/lib/db/settings";
import { suggestCommitments, weekLine } from "@/lib/domain/commitments";
import { doneMinutes, overPlannedWarning, weekCapacity, weekLeaves } from "@/lib/domain/capacity";
import { addDays, isDateString, isoWeek, label, weekEnd, weekStart } from "@/lib/domain/dates";
import { formatDuration } from "@/lib/domain/format";
import { getToday } from "@/lib/today";

const CLOSED_LABEL = { carried_forward: "Carried forward", dropped: "Dropped", skipped: "Skipped" } as const;

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const today = await getToday();
  const db = getDb();
  const settings = await getSettings(db); // sets the week start before any date maths below
  const current = await ensureWeek(db, today); // closes finished weeks so their scores are frozen
  // With no week asked for, review the last finished week: this one if it was closed early, else the one before.
  const ws = isDateString(week) ? weekStart(week) : current.closedAt ? current.weekStart : addDays(current.weekStart, -7);
  const nextWs = addDays(ws, 7);
  await generateInstances(db, today, addDays(nextWs, 6)); // next week must already hold its repeating tasks to be planned honestly
  const [goals, saved, plan, promisedHere, nextPlan, nextPromised] = await Promise.all([
    listGoals(db), getReview(db, ws), getWeekPlan(db, ws), listCommitments(db, ws), getWeekPlan(db, nextWs), listCommitments(db, nextWs),
  ]);
  const latest = await latestReviews(db, today); // writes the newest week and month reviews the first time
  const weekReview = latest.week?.periodStart === ws ? latest.week : await getReviewFor(db, "week", ws);
  const promisedIds = new Set(promisedHere.map((c) => c.goalId).filter((id): id is number => id != null));
  const scoreLine = plan?.closedAt ? `Kept ${plan.kept} of ${plan.committed}` : promisedHere.length ? weekLine(goals, promisedHere.map((c) => c.goalId)).split(" this week")[0] : null;

  // "Choose your N" for the week after the one reviewed, while that week is still open.
  const canPick = nextWs > weekStart(today) || (nextPlan != null && nextPlan.closedAt == null);
  const nextLimit = canPick ? await upcomingLimit(db, nextWs) : 0;
  const nextEnd = weekEnd(nextWs);
  const nextPool = goals.filter((g) => g.horizon === "week" && g.endDate >= nextWs && g.endDate <= nextEnd && (g.status === "planned" || g.status === "in_progress"));
  const chosen = new Set(nextPromised.length ? nextPromised.map((c) => c.goalId) : suggestCommitments(nextPool, goals, nextLimit, today));
  const pickItems = nextPool
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((g) => ({ id: g.id, title: g.title, estMinutes: g.estMinutes, date: g.endDate, checked: chosen.has(g.id) }));

  const cap = weekCapacity(goals, ws, settings.weeklyCapacityMinutes);
  const nextCap = weekCapacity(goals, nextWs, settings.weeklyCapacityMinutes);
  const warning = overPlannedWarning(cap);
  const inWeek = weekLeaves(goals, ws);
  const tracked = inWeek.reduce((s, g) => s + g.actualMinutes, 0);
  const stillOpen = inWeek.filter((g) => g.status === "planned" || g.status === "in_progress");
  // A promised weekly goal not finished in its week is not kept, and that is final: no carry, no drop.
  // A closed week reads its frozen result, so a late tick doesn't turn a miss into a keep.
  const notKept = plan?.closedAt
    ? promisedHere.filter((c) => c.kept === false).map((c) => ({ id: c.id, title: c.title }))
    : goals.filter((g) => promisedIds.has(g.id) && g.status !== "completed").map((g) => ({ id: g.id, title: g.title }));
  const unfinished = stillOpen.filter((g) => !promisedIds.has(g.id));
  const closed = inWeek.filter((g) => g.status === "carried_forward" || g.status === "dropped" || g.status === "skipped");

  return (
    <main className="mx-auto max-w-2xl space-y-s4 p-s2 md:p-s4">
      <header className="space-y-1">
        <p className="eyebrow">Closing the week</p>
        <h1 className="text-4xl">Week {isoWeek(ws)}</h1>
        <div className="flex items-center gap-2 text-sm text-muted">
          <Link href={`/review?week=${addDays(ws, -7)}`} aria-label="Previous week"><ChevronLeft size={18} strokeWidth={1.5} /></Link>
          <span>{label(ws)} to {label(weekEnd(ws))}</span>
          <Link href={`/review?week=${addDays(ws, 7)}`} aria-label="Next week"><ChevronRight size={18} strokeWidth={1.5} /></Link>
        </div>
      </header>

      {(latest.month || weekReview) && (
        <div className="space-y-s2">
          {latest.month && <CoachReviewCard review={latest.month} />}
          {weekReview && <CoachReviewCard review={weekReview} />}
        </div>
      )}

      <section className="grid grid-cols-2 gap-y-s2 border-y border-border py-s2 text-center sm:grid-cols-4 sm:divide-x sm:divide-border">
        <div><p className="eyebrow">Planned</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.planned)}</p></div>
        <div><p className="eyebrow">Completed</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.completed)}</p>{tracked > 0 && <p className="text-xs text-muted">{formatDuration(tracked)} tracked</p>}</div>
        <div><p className="eyebrow">Remaining</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.remaining)}</p></div>
        <div><p className="eyebrow">Capacity</p><p className="mt-1 font-heading text-2xl">{formatDuration(settings.weeklyCapacityMinutes)}</p></div>
      </section>

      {scoreLine && (
        <section className="space-y-1">
          <p className="eyebrow">Promises</p>
          <p className="font-heading text-3xl">{scoreLine}</p>
          {notKept.length > 0 && (
            <ul className="divide-y divide-border border-y border-border text-sm">
              {notKept.map((g) => (
                <li key={g.id} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1 truncate">{g.title}</span>
                  <span className="text-xs font-medium text-behind">Not kept</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {warning && (
        <p role="alert" className="flex items-start gap-2 border-l-2 border-behind pl-s2 text-sm text-behind"><AlertTriangle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" />{warning}</p>
      )}

      <section className="space-y-s1">
        <div>
          <p className="eyebrow">Unfinished work · {unfinished.length}</p>
          <h2 className="text-2xl">{unfinished.length === 0 ? "Nothing left over" : "What happens to each of these?"}</h2>
        </div>
        {unfinished.length === 0 ? (
          <p className="text-sm text-muted">Everything still planned this week is done.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {unfinished.map((g) => <CarryOrDrop key={g.id} weekStart={ws} goal={g} />)}
          </ul>
        )}
        <p className="text-sm text-muted">
          Next week ({label(nextWs)}) has <span className="font-medium text-text">{formatDuration(nextCap.planned)}</span> planned of {formatDuration(settings.weeklyCapacityMinutes)}
          {nextCap.over > 0 ? <span className="text-behind">, over by {formatDuration(nextCap.over)}</span> : <>, {formatDuration(nextCap.available)} free</>}.
        </p>
      </section>

      {closed.length > 0 && (
        <section className="space-y-s1">
          <p className="eyebrow">Already decided</p>
          <ul className="divide-y divide-border border-y border-border text-sm">
            {closed.map((g) => (
              <li key={g.id} className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1 truncate">{g.title}</span>
                <span className="text-xs text-muted">{CLOSED_LABEL[g.status as keyof typeof CLOSED_LABEL]}{doneMinutes(g) > 0 && ` · ${formatDuration(doneMinutes(g))} done`}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {canPick && (
        <WeekPicker key={nextWs} weekStart={nextWs} limit={nextLimit} capacityMinutes={settings.weeklyCapacityMinutes} pool={pickItems} heading={nextLimit > 0 ? `Choose your ${nextLimit} for next week` : "Choose next week's goals"} />
      )}

      <section className="space-y-s1">
        <div>
          <p className="eyebrow">Look back, then forward</p>
          <h2 className="text-2xl">Notes for the week</h2>
        </div>
        <ReviewNotes key={ws} weekStart={ws} initial={{ wins: saved?.wins ?? "", blockers: saved?.blockers ?? "", nextFocus: saved?.nextFocus ?? "" }} />
      </section>
    </main>
  );
}
