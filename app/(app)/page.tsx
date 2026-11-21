import Link from "next/link";
import { Settings } from "lucide-react";
import PaceBadge from "@/components/PaceBadge";
import PhotoSlot from "@/components/PhotoSlot";
import QuickAdd from "@/components/QuickAdd";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { getSettings } from "@/lib/db/settings";
import { defaultSlotFor } from "@/lib/domain/areas";
import { weekEnd, weekStart } from "@/lib/domain/dates";
import { dayUsage, weekCapacity } from "@/lib/domain/capacity";
import { formatHours, longDate } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { glanceGoals, isDone, nextTask, tasksFor, weekSummary } from "@/lib/domain/tasks";
import Badges from "@/components/Badges";
import { getXpSummary } from "@/lib/db/xp";
import { getHeroSlot } from "@/lib/photos/server";
import { getToday } from "@/lib/today";
import AddToggle from "@/components/AddToggle";

const LINE = "You said you wanted that life. Are you acting like it today?";

export default async function Home() {
  const today = await getToday();
  const db = getDb();
  const [goals, settings, hero, xp] = await Promise.all([listGoals(db), getSettings(db), getHeroSlot(), getXpSummary(db, today)]);
  const tasks = tasksFor(goals, today);
  const next = nextTask(goals, today);
  const usage = dayUsage(goals, today, settings.dailyCapacityHours);
  const left = settings.dailyCapacityHours - usage.planned;
  const week = weekSummary(goals, today);
  const cap = weekCapacity(goals, weekStart(today), settings.weeklyCapacityHours);
  const glance = glanceGoals(goals, today);
  const usedPct = Math.round(usage.usedFraction * 100);

  return (
    <main className="md:p-s4">
      <section className="relative isolate flex min-h-[420px] flex-col justify-between overflow-hidden bg-[#1a1613] p-s3 text-white md:min-h-[320px] md:rounded-2xl">
        {hero && <div className="absolute inset-0 -z-10"><PhotoSlot slot={hero} className="h-full w-full" /></div>}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-black/30" />
        <div className="flex items-center justify-between text-sm">
          <span>{longDate(today)}</span>
          <Link href="/settings" aria-label="Settings" className="md:hidden"><Settings size={20} strokeWidth={1.5} /></Link>
        </div>
        <div className="max-w-md space-y-s1">
          <h1 className="text-3xl font-semibold leading-tight md:text-4xl">{LINE}</h1>
          <p className="text-sm text-white/80">
            {usage.planned === 0
              ? "Nothing planned yet. Add one task."
              : left >= 0
                ? `${Math.min(usedPct, 999)}% of today's time used · ${formatHours(left)} left`
                : `${usedPct}% of today's time used · over by ${formatHours(-left)}`}
          </p>
          <Badges enabled={settings.gamification} streak={xp.streak} level={xp.level} xp={xp.totalXp} />
        </div>
      </section>

      <div className="space-y-s3 p-s2 md:grid md:grid-cols-[1.4fr_1fr_1fr] md:items-start md:gap-s3 md:space-y-0 md:px-0 md:pt-s3">
        <section className="relative z-10 -mt-s5 rounded-2xl bg-surface p-s2 shadow-sm md:mt-0">
          <div className="flex items-center justify-between">
            <h2 className="text-lg">Today <span className="font-sans text-sm text-muted">· {tasks.length} task{tasks.length === 1 ? "" : "s"}{usage.planned > 0 && ` · ${formatHours(usage.planned)}`}</span></h2>
            <AddToggle horizon="day" />
          </div>
          <TaskList key={tasks.map((t) => `${t.id}:${isDone(t)}`).join()} tasks={tasks.map((t) => ({ id: t.id, title: t.title, estHours: t.estHours, target: t.target, done: isDone(t) }))} />
          <div className="mt-s2">
            <StartNextTask next={next && { id: next.id, title: next.title, actualHours: next.actualHours, target: next.target }} />
          </div>
        </section>

        <section className="rounded-2xl bg-surface p-s2 shadow-sm">
          <h2 className="text-lg">This Week</h2>
          {week.count === 0 ? (
            <p className="py-s2 text-sm text-muted">No goals for this week yet.</p>
          ) : (
            <>
              <div className="mt-s1 flex items-end gap-s3">
                <div><p className="text-2xl font-semibold">{Math.round(week.progress * 100)}%</p><p className="text-xs text-muted">Completed</p></div>
                <div><p className="text-2xl font-semibold">{Math.round(week.elapsed * 100)}%</p><p className="text-xs text-muted">Time elapsed</p></div>
              </div>
              <div className="mt-s1"><PaceBadge status={week.status} delta={week.delta} /></div>
              <div className="mt-s2 h-1.5 rounded-full bg-border"><div className="h-full rounded-full bg-text" style={{ width: `${Math.round(week.progress * 100)}%` }} /></div>
            </>
          )}
        </section>

        <section className="rounded-2xl bg-surface p-s2 shadow-sm">
          <h2 className="text-lg">Capacity</h2>
          <dl className="mt-s1 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-muted">Planned</dt><dd>{formatHours(cap.planned)}</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Available</dt><dd>{formatHours(cap.available)}</dd></div>
          </dl>
          {cap.over > 0 && <p className="mt-s1 rounded-lg bg-behind/10 px-3 py-2 text-center text-xs font-medium text-behind">Over by {formatHours(cap.over)}</p>}
        </section>
      </div>

      {glance.length > 0 && (
        <section className="space-y-s1 px-s2 md:px-0">
          <h2 className="text-lg">Goals at a Glance</h2>
          <div className="grid grid-cols-1 gap-s2 sm:grid-cols-2 md:grid-cols-4">
            {glance.map((g) => {
              const p = pace(g, today);
              return (
                <Link key={g.id} href={`/goals/${g.id}`} className="flex items-center gap-2 rounded-xl bg-surface p-2 shadow-sm">
                  <PhotoSlot slot={defaultSlotFor(g.area)} className="h-12 w-12 shrink-0 rounded-lg" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{g.title}</p>
                    <p className="text-xs text-muted">{Math.round(g.progress * 100)}%</p>
                    <PaceBadge status={p.status} delta={p.delta} />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
