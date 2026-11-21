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
    <main className="mx-auto max-w-2xl space-y-s3 p-s2 md:p-s4">
      <header className="space-y-1">
        <h1 className="text-3xl">Weekly Review</h1>
        <div className="flex items-center gap-2 text-sm text-muted">
          <Link href={`/review?week=${addDays(ws, -7)}`} aria-label="Previous week"><ChevronLeft size={18} strokeWidth={1.5} /></Link>
          <span>Week {isoWeek(ws)} · {label(ws)} to {label(weekEnd(ws))}</span>
          <Link href={`/review?week=${addDays(ws, 7)}`} aria-label="Next week"><ChevronRight size={18} strokeWidth={1.5} /></Link>
        </div>
      </header>

      <section className="grid grid-cols-3 gap-s1 rounded-2xl bg-surface p-s2 text-center shadow-sm">
        <div><p className="text-xs text-muted">Planned</p><p className="text-xl font-semibold">{formatHours(cap.planned)}</p></div>
        <div><p className="text-xs text-muted">Completed</p><p className="text-xl font-semibold">{formatHours(cap.completed)}</p>{actual > 0 && <p className="text-xs text-muted">{formatHours(actual)} tracked</p>}</div>
        <div><p className="text-xs text-muted">Capacity</p><p className="text-xl font-semibold">{formatHours(settings.weeklyCapacityHours)}</p></div>
      </section>

      {warning && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-behind/10 px-4 py-3 text-sm text-behind"><AlertTriangle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0" />{warning}</p>
      )}

      <section className="space-y-1">
        <h2 className="text-lg">Unfinished work <span className="font-sans text-sm text-muted">({unfinished.length})</span></h2>
        {unfinished.length === 0 ? (
          <p className="text-sm text-muted">Nothing left over. Everything planned this week is done.</p>
        ) : (
          <ul className="divide-y divide-border rounded-2xl bg-surface px-s2 shadow-sm">
            {unfinished.map((g) => (
              <CarryOrDrop key={g.id} weekStart={ws} item={{ goal: g, progress: g.target > 0 ? Math.min(1, g.current / g.target) : 0 }} />
            ))}
          </ul>
        )}
      </section>

      <ReviewNotes key={ws} weekStart={ws} initial={{ wins: saved?.wins ?? "", blockers: saved?.blockers ?? "", nextFocus: saved?.nextFocus ?? "" }} />
    </main>
  );
}
