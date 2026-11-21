import Link from "next/link";
import Badges from "@/components/Badges";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import { getXpSummary } from "@/lib/db/xp";
import { label } from "@/lib/domain/dates";
import { getToday } from "@/lib/today";

export default async function ProgressPage() {
  const today = await getToday();
  const db = getDb();
  const [settings, s] = await Promise.all([getSettings(db), getXpSummary(db, today)]);

  return (
    <main className="mx-auto max-w-2xl space-y-s3 p-s2 md:p-s4">
      <h1 className="text-3xl">Progress</h1>

      {!settings.gamification ? (
        <p className="rounded-2xl bg-surface p-s2 text-sm text-muted shadow-sm">
          Streaks, levels and XP are switched off. Turn them on in <Link href="/settings" className="underline">Settings</Link>.
        </p>
      ) : (
        <>
          <Badges enabled streak={s.streak} level={s.level} xp={s.totalXp} />
          <section className="space-y-2 rounded-2xl bg-surface p-s2 shadow-sm">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg">Level {s.level}</h2>
              <p className="text-sm text-muted">{s.toNext} XP to level {s.level + 1}</p>
            </div>
            <div className="h-1.5 rounded-full bg-border" role="progressbar" aria-valuenow={s.intoLevel} aria-valuemin={0} aria-valuemax={s.intoLevel + s.toNext}>
              <div className="h-full rounded-full bg-text" style={{ width: `${(s.intoLevel / (s.intoLevel + s.toNext)) * 100}%` }} />
            </div>
            <p className="text-sm text-muted">
              {s.streak === 0 ? "No streak yet. Finish one task today to start it." : `${s.streak} day${s.streak === 1 ? "" : "s"} in a row with a finished task.`}
            </p>
          </section>

          <section className="space-y-1">
            <h2 className="text-lg">History</h2>
            {s.history.length === 0 ? (
              <p className="text-sm text-muted">XP appears here when you finish a day or week goal. Editing earns nothing.</p>
            ) : (
              <ul className="divide-y divide-border rounded-2xl bg-surface px-s2 shadow-sm">
                {s.history.map((h) => (
                  <li key={h.goalId} className="flex items-center gap-3 py-3 text-sm">
                    <span className="w-14 shrink-0 text-xs text-muted">{label(h.day)}</span>
                    <Link href={`/goals/${h.goalId}`} className="min-w-0 flex-1 truncate">{h.title}</Link>
                    <span className="font-medium text-ahead">+{h.points}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
