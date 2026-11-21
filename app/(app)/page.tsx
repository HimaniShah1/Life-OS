import Link from "next/link";
import { Settings } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import PaceBadge from "@/components/PaceBadge";
import PendingTasks from "@/components/PendingTasks";
import Photo from "@/components/Photo";
import ProgressBar from "@/components/ProgressBar";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { generateInstances } from "@/lib/db/recurrence";
import { getSettings } from "@/lib/db/settings";
import { getXpSummary } from "@/lib/db/xp";
import { dayUsage, weekCapacity } from "@/lib/domain/capacity";
import { weekStart } from "@/lib/domain/dates";
import { formatDuration, formatMinutes, longDate } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { ancestors, glanceGoals, isDone, nextTask, tasksFor, weekSummary } from "@/lib/domain/tasks";
import { getAreaLookup, getHeroImageId } from "@/lib/server/data";
import { getToday } from "@/lib/today";

const LINE = "You said you wanted that life. Are you acting like it today?";

export default async function Home() {
  const today = await getToday();
  const db = getDb();
  await generateInstances(db, today); // today's repeating tasks exist as real rows before the page reads them
  const [goals, settings, hero, xp, areas] = await Promise.all([listGoals(db), getSettings(db), getHeroImageId(), getXpSummary(db, today), getAreaLookup()]);
  const tasks = tasksFor(goals, today);
  const next = nextTask(goals, today);
  const usage = dayUsage(goals, today, settings.dailyCapacityMinutes);
  const left = settings.dailyCapacityMinutes - usage.planned;
  const week = weekSummary(goals, today);
  const cap = weekCapacity(goals, weekStart(today), settings.weeklyCapacityMinutes);
  const glance = glanceGoals(goals, today);
  const why = next ? ancestors(goals, next.id)[0] : null; // the year goal this task serves
  const remaining = tasks.filter((t) => !isDone(t));

  return (
    <main className="md:p-s4">
      <section className="relative isolate flex min-h-[300px] flex-col justify-between overflow-hidden bg-[#1a1613] p-s3 text-white md:min-h-[300px] md:rounded-2xl">
        {hero != null && <div className="absolute inset-0 -z-10"><Photo id={hero} className="h-full w-full" /></div>}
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
                    {next.estMinutes > 0 && <>{formatMinutes(next.estMinutes)} · </>}
                    {why ? <>for {why.title}</> : areas.name(next)}
                  </p>
                </div>
                <Photo id={areas.imageId(next)} label={areas.name(next)} className="hidden h-16 w-16 shrink-0 rounded-xl sm:block" />
              </div>
            ) : (
              <p className="mt-s1 font-heading text-2xl leading-snug">{tasks.length ? "Everything planned for today is done." : "Nothing planned yet."}</p>
            )}
            <div className="mt-s2 flex items-center gap-s2">
              <StartNextTask next={next && { id: next.id, title: next.title, actualMinutes: next.actualMinutes, target: next.target }} />
              <p className="text-sm text-muted">
                {usage.planned === 0 ? "Add one small task." : left >= 0 ? `${formatDuration(left)} left today` : `Over by ${formatDuration(-left)} today`}
                {settings.gamification && settings.streakEnabled && xp.streak > 0 && <> · {xp.streak} day streak</>}
              </p>
            </div>
          </section>

          <section className="py-s3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl">Today <span className="font-sans text-sm text-muted">{remaining.length} to go{usage.planned > 0 && ` · ${formatDuration(usage.planned)} planned`}</span></h2>
              <AddToggle horizon="day" label="Add a task for today" />
            </div>
            <TaskList key={tasks.map((t) => `${t.id}:${isDone(t)}`).join()} tasks={tasks.map((t) => ({ id: t.id, title: t.title, estMinutes: t.estMinutes, target: t.target, done: isDone(t) }))} />
            <PendingTasks date={today} />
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
                <p className="font-heading text-3xl">{formatDuration(cap.planned)}<span className="mt-0.5 block font-sans text-sm text-muted">of {formatDuration(settings.weeklyCapacityMinutes)}</span></p>
                <ProgressBar value={settings.weeklyCapacityMinutes ? cap.planned / settings.weeklyCapacityMinutes : 0} />
                <p className={`text-xs font-medium ${cap.over > 0 ? "text-behind" : "text-muted"}`}>{cap.over > 0 ? `Over by ${formatDuration(cap.over)}` : `${formatDuration(cap.available)} still free`}</p>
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
                    <Photo id={areas.imageId(g)} label={areas.name(g)} className="h-full w-full transition-transform duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                    <p className="absolute bottom-2 left-3 right-3 text-xs font-medium uppercase tracking-widest text-white/90">{areas.name(g)}</p>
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
