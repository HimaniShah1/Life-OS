import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import CarryOrDrop from "@/components/CarryOrDrop";
import ReviewNotes from "@/components/ReviewNotes";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { getReview } from "@/lib/db/reviews";
import { generateInstances } from "@/lib/db/recurrence";
import { getSettings } from "@/lib/db/settings";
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
  const ws = weekStart(isDateString(week) ? week : today);
  const nextWs = addDays(ws, 7);
  await generateInstances(db, today, addDays(nextWs, 6)); // next week must already hold its repeating tasks to be planned honestly
  const [goals, saved] = await Promise.all([listGoals(db), getReview(db, ws)]);

  const cap = weekCapacity(goals, ws, settings.weeklyCapacityMinutes);
  const nextCap = weekCapacity(goals, nextWs, settings.weeklyCapacityMinutes);
  const warning = overPlannedWarning(cap);
  const inWeek = weekLeaves(goals, ws);
  const tracked = inWeek.reduce((s, g) => s + g.actualMinutes, 0);
  const unfinished = inWeek.filter((g) => g.status === "planned" || g.status === "in_progress");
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

      <section className="grid grid-cols-2 gap-y-s2 border-y border-border py-s2 text-center sm:grid-cols-4 sm:divide-x sm:divide-border">
        <div><p className="eyebrow">Planned</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.planned)}</p></div>
        <div><p className="eyebrow">Completed</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.completed)}</p>{tracked > 0 && <p className="text-xs text-muted">{formatDuration(tracked)} tracked</p>}</div>
        <div><p className="eyebrow">Remaining</p><p className="mt-1 font-heading text-2xl">{formatDuration(cap.remaining)}</p></div>
        <div><p className="eyebrow">Capacity</p><p className="mt-1 font-heading text-2xl">{formatDuration(settings.weeklyCapacityMinutes)}</p></div>
      </section>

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
