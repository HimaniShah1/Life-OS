import Link from "next/link";
import { Settings } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import PaceBadge from "@/components/PaceBadge";
import PhotoSlot from "@/components/PhotoSlot";
import ProgressBar from "@/components/ProgressBar";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { getSettings } from "@/lib/db/settings";
import { getXpSummary } from "@/lib/db/xp";
import { AREA_LABELS, defaultSlotFor } from "@/lib/domain/areas";
import { dayUsage, weekCapacity } from "@/lib/domain/capacity";
import { weekStart } from "@/lib/domain/dates";
import { formatHours, formatMinutes, longDate } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { ancestors, glanceGoals, isDone, nextTask, tasksFor, weekSummary } from "@/lib/domain/tasks";
import { getHeroSlot } from "@/lib/photos/server";
import { getToday } from "@/lib/today";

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
  const why = next ? ancestors(goals, next.id)[0] : null; // the year goal this task serves
  const remaining = tasks.filter((t) => !isDone(t));

  return (
    <main className="md:p-s4">
      <section className="relative isolate flex min-h-[300px] flex-col justify-between overflow-hidden bg-[#1a1613] p-s3 text-white md:min-h-[300px] md:rounded-2xl">
        {hero && <div className="absolute inset-0 -z-10"><PhotoSlot slot={hero} className="h-full w-full" /></div>}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/20 to-black/35" />
        <div className="flex items-center justify-between text-sm text-white/90">
          <span>{longDate(today)}</span>
          <Link href="/settings" aria-label="Settings" className="md:hidden"><Settings size={20} strokeWidth={1.5} /></Link>
        </div>
        <h1 className="max-w-md text-3xl font-semibold leading-tight md:text-4xl">{LINE}</h1>
      </section>

      <div className="px-s2 md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:gap-s5 md:px-0">
        <div>
          {/* NEXT: the one thing to do now */}
          <section className="border-b border-border py-s3">
            <p className="eyebrow">{next ? "Next" : "Today"}</p>
            {next ? (
              <div className="mt-s1 flex items-center gap-s2">
                <div className="min-w-0 flex-1">
                  <Link href={`/goals/${next.id}`} className="block font-heading text-2xl leading-snug">{next.title}</Link>
                  <p className="mt-1 text-sm text-muted">
                    {next.estHours > 0 && <>{formatMinutes(next.estHours)} · </>}
                    {why ? <>for {why.title}</> : AREA_LABELS[next.area]}
                  </p>
                </div>
                <PhotoSlot slot={defaultSlotFor(next.area)} className="hidden h-16 w-16 shrink-0 rounded-xl sm:block" />
              </div>
            ) : (
              <p className="mt-s1 font-heading text-2xl leading-snug">{tasks.length ? "Everything planned for today is done." : "Nothing planned yet."}</p>
            )}
            <div className="mt-s2 flex items-center gap-s2">
              <StartNextTask next={next && { id: next.id, title: next.title, actualHours: next.actualHours, target: next.target }} />
              <p className="text-sm text-muted">
                {usage.planned === 0 ? "Add one small task." : left >= 0 ? `${formatHours(left)} left today` : `Over by ${formatHours(-left)} today`}
                {settings.gamification && xp.streak > 0 && <> · {xp.streak} day streak</>}
              </p>
            </div>
          </section>

          <section className="py-s3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl">Today <span className="font-sans text-sm text-muted">{remaining.length} to go{usage.planned > 0 && ` · ${formatHours(usage.planned)} planned`}</span></h2>
              <AddToggle horizon="day" label="Add a task for today" />
            </div>
            <TaskList key={tasks.map((t) => `${t.id}:${isDone(t)}`).join()} tasks={tasks.map((t) => ({ id: t.id, title: t.title, estHours: t.estHours, target: t.target, done: isDone(t) }))} />
          </section>
        </div>

        {/* Where I stand */}
        <aside className="border-t border-border py-s3 md:border-t-0">
          <p className="eyebrow">Where I stand</p>
          <dl className="mt-s2 grid grid-cols-2 gap-s3 md:grid-cols-1 md:gap-s4">
            <div>
              <dt className="text-sm text-muted">This week</dt>
              {week.count === 0 ? (
                <dd className="mt-1 text-sm text-muted">No goals for this week yet.</dd>
              ) : (
                <dd className="mt-1 space-y-2">
                  <p className="font-heading text-3xl">{Math.round(week.progress * 100)}%<span className="mt-0.5 block font-sans text-sm text-muted">of {Math.round(week.elapsed * 100)}% time gone</span></p>
                  <ProgressBar value={week.progress} marker={week.elapsed} />
                  <PaceBadge status={week.status} delta={week.delta} />
                </dd>
              )}
            </div>
            <div>
              <dt className="text-sm text-muted">Weekly capacity</dt>
              <dd className="mt-1 space-y-2">
                <p className="font-heading text-3xl">{formatHours(cap.planned)}<span className="mt-0.5 block font-sans text-sm text-muted">of {formatHours(settings.weeklyCapacityHours)}</span></p>
                <ProgressBar value={settings.weeklyCapacityHours ? cap.planned / settings.weeklyCapacityHours : 0} />
                <p className={`text-xs font-medium ${cap.over > 0 ? "text-behind" : "text-muted"}`}>{cap.over > 0 ? `Over by ${formatHours(cap.over)}` : `${formatHours(cap.available)} still free`}</p>
              </dd>
            </div>
          </dl>
        </aside>
      </div>

      {glance.length > 0 && (
        <section className="border-t border-border px-s2 py-s3 md:px-0">
          <div className="flex items-baseline justify-between">
            <p className="eyebrow">Why I am doing this</p>
            <Link href="/goals" className="text-sm text-muted underline-offset-4 hover:underline">All goals</Link>
          </div>
          <div className="mt-s2 grid grid-cols-2 gap-s2 md:grid-cols-4">
            {glance.map((g) => {
              const p = pace(g, today);
              return (
                <Link key={g.id} href={`/goals/${g.id}`} className="group block">
                  <div className="relative aspect-[4/5] overflow-hidden rounded-xl">
                    <PhotoSlot slot={defaultSlotFor(g.area)} className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <p className="absolute bottom-2 left-3 right-3 text-xs font-medium uppercase tracking-widest text-white/90">{AREA_LABELS[g.area]}</p>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium leading-snug">{g.title}</p>
                  <p className="mt-1 flex items-center gap-2 text-xs"><span className="tabular-nums text-muted">{Math.round(g.progress * 100)}%</span><PaceBadge status={p.status} delta={p.delta} /></p>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </main>
  );
}
