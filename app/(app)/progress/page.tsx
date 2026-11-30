import Link from "next/link";
import PaceBadge from "@/components/PaceBadge";
import Photo from "@/components/Photo";
import ProgressBar from "@/components/ProgressBar";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { getSettings } from "@/lib/db/settings";
import { listActivity } from "@/lib/db/activity";
import { getXpSummary } from "@/lib/db/xp";
import { weekCapacity, weekLeaves } from "@/lib/domain/capacity";
import { completedDays } from "@/lib/domain/history";
import { addDays, label, weekStart } from "@/lib/domain/dates";
import { formatDuration } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { glanceGoals, isDone, weekSummary } from "@/lib/domain/tasks";
import { getAreaLookup } from "@/lib/server/data";
import { getToday } from "@/lib/today";

const DAYS = 28;

export default async function ProgressPage() {
  const today = await getToday();
  const db = getDb();
  const [goals, settings, s, events] = await Promise.all([listGoals(db), getSettings(db), getXpSummary(db, today), listActivity(db, { fromDay: addDays(today, -28), limit: 500 })]);
  const ws = weekStart(today);
  const areas = await getAreaLookup();
  const cap = weekCapacity(goals, ws, settings.weeklyCapacityMinutes);
  const leaves = weekLeaves(goals, ws);
  const doneCount = leaves.filter(isDone).length;
  const week = weekSummary(goals, today);
  const running = glanceGoals(goals, today, 12).filter((g) => g.horizon !== "day").slice(0, 8);
  const active = completedDays(events);
  const days = Array.from({ length: DAYS }, (_, i) => addDays(today, i - (DAYS - 1)));
  const activeDays = days.filter((d) => active.has(d)).length;

  return (
    <main className="mx-auto max-w-2xl space-y-s4 p-s2 md:p-s4">
      <header className="space-y-1">
        <p className="eyebrow">Progress</p>
        <h1 className="text-3xl leading-tight md:text-4xl">Am I becoming the person I said I wanted to be?</h1>
      </header>

      <section className="space-y-s2 border-t border-border pt-s3">
        <p className="eyebrow">Work finished this week</p>
        <p className="font-heading text-5xl">{doneCount}<span className="mt-1 block font-sans text-sm text-muted">of {leaves.length} planned task{leaves.length === 1 ? "" : "s"} · {formatDuration(cap.completed)} of {formatDuration(cap.planned)}</span></p>
        {week.count > 0 && (
          <div className="space-y-2">
            <ProgressBar value={week.progress} marker={week.elapsed} />
            <p className="flex items-center gap-2 text-sm text-muted">Week goals {Math.round(week.progress * 100)}% done, {Math.round(week.elapsed * 100)}% of the week gone <PaceBadge status={week.status} delta={week.delta} /></p>
          </div>
        )}
      </section>

      <section className="space-y-s1 border-t border-border pt-s3">
        <p className="eyebrow">Goals against time</p>
        {running.length === 0 ? (
          <p className="text-sm text-muted">No goals are running today. <Link href="/goals" className="underline">Add one.</Link></p>
        ) : (
          <ul className="divide-y divide-border">
            {running.map((g) => {
              const p = pace(g, today);
              return (
                <li key={g.id}>
                  <Link href={`/goals/${g.id}`} className="flex items-center gap-s2 py-s2">
                    <Photo id={areas.imageId(g)} label={areas.name(g)} shape="square" className="h-14 w-14 shrink-0 rounded-lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="eyebrow">{areas.name(g)}</p>
                      <p className="truncate text-[15px] font-medium">{g.title}</p>
                      <ProgressBar value={g.progress} marker={p.expected} />
                      <PaceBadge status={p.status} delta={p.delta} />
                    </div>
                    <p className="shrink-0 font-heading text-2xl">{Math.round(g.progress * 100)}%</p>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="space-y-s2 border-t border-border pt-s3">
        <p className="eyebrow">Consistency · <Link href="/history" className="normal-case tracking-normal underline">full history</Link></p>
        <p className="font-heading text-3xl">{activeDays}<span className="mt-0.5 block font-sans text-sm text-muted">of the last {DAYS} days had finished work</span></p>
        <div className="grid grid-cols-14 gap-1.5 md:grid-cols-28" role="img" aria-label={`${activeDays} of the last ${DAYS} days with finished work`}>
          {days.map((d) => <span key={d} title={label(d)} className={`aspect-square rounded-sm ${active.has(d) ? "bg-text" : "bg-border"}`} />)}
        </div>
      </section>

      {settings.gamification && (settings.xpEnabled || settings.streakEnabled) ? (
        <section className="space-y-s2 border-t border-border pt-s3">
          <p className="eyebrow">{[settings.xpEnabled && "Level and XP", settings.streakEnabled && "Streak"].filter(Boolean).join(" and ")}</p>
          <p className="text-sm">
            {[
              settings.xpEnabled && `Level ${s.level}`,
              settings.streakEnabled && (s.streak === 0 ? "no streak yet" : `${s.streak} day streak`),
              settings.xpEnabled && `${s.totalXp.toLocaleString("en-US")} XP`,
            ].filter(Boolean).join(" · ")}
            {settings.xpEnabled && <span className="text-muted"> · {s.toNext} XP to level {s.level + 1}</span>}
          </p>
          {settings.xpEnabled && <ProgressBar value={s.intoLevel / (s.intoLevel + s.toNext)} />}
          {settings.xpEnabled && s.history.length > 0 && (
            <ul className="divide-y divide-border">
              {s.history.slice(0, 8).map((h) => (
                <li key={h.goalId} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="w-14 shrink-0 text-xs text-muted">{label(h.day)}</span>
                  <Link href={`/goals/${h.goalId}`} className="min-w-0 flex-1 truncate">{h.title}</Link>
                  <span className="text-xs text-muted">+{h.points} XP</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : (
        <p className="border-t border-border pt-s3 text-sm text-muted">Streaks, levels and XP are switched off. Your history is kept. Turn them on in <Link href="/settings" className="underline">Settings</Link>.</p>
      )}
    </main>
  );
}
