import Link from "next/link";
import { AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react";
import CarryOrDrop from "@/components/CarryOrDrop";
import ReviewNotes from "@/components/ReviewNotes";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { getReview } from "@/lib/db/reviews";
import { getSettings } from "@/lib/db/settings";
import { overPlannedWarning, weekCapacity, weekLeaves } from "@/lib/domain/capacity";
import { addDays, isDateString, isoWeek, label, weekEnd, weekStart } from "@/lib/domain/dates";
import { formatHours } from "@/lib/domain/format";
import { isDone } from "@/lib/domain/tasks";
import { getToday } from "@/lib/today";

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const { week } = await searchParams;
  const today = await getToday();
  const ws = weekStart(isDateString(week) ? week : today);
  const db = getDb();
  const [goals, settings, saved] = await Promise.all([listGoals(db), getSettings(db), getReview(db, ws)]);

  const cap = weekCapacity(goals, ws, settings.weeklyCapacityHours);
  const warning = overPlannedWarning(cap);
  const inWeek = weekLeaves(goals, ws);
  const actual = inWeek.reduce((s, g) => s + g.actualHours, 0);
  const unfinished = inWeek.filter((g) => !isDone(g));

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

      <section className="grid grid-cols-3 divide-x divide-border border-y border-border py-s2 text-center">
        <div><p className="eyebrow">Planned</p><p className="mt-1 font-heading text-2xl">{formatHours(cap.planned)}</p></div>
        <div><p className="eyebrow">Completed</p><p className="mt-1 font-heading text-2xl">{formatHours(cap.completed)}</p>{actual > 0 && <p className="text-xs text-muted">{formatHours(actual)} tracked</p>}</div>
        <div><p className="eyebrow">Capacity</p><p className="mt-1 font-heading text-2xl">{formatHours(settings.weeklyCapacityHours)}</p></div>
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
          <p className="text-sm text-muted">Everything planned this week is done.</p>
        ) : (
          <ul className="divide-y divide-border border-y border-border">
            {unfinished.map((g) => (
              <CarryOrDrop key={g.id} weekStart={ws} item={{ goal: g, progress: g.target > 0 ? Math.min(1, g.current / g.target) : 0 }} />
            ))}
          </ul>
        )}
      </section>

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
