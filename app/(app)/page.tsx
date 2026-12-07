import Link from "next/link";
import { ChevronRight, Flame, Settings } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import CloseToday from "@/components/CloseToday";
import CoachReviewCard from "@/components/CoachReviewCard";
import WeekDays from "@/components/WeekDays";
import WeekPicker from "@/components/WeekPicker";
import Welcome from "@/components/Welcome";
import PaceBadge from "@/components/PaceBadge";
import PendingTasks from "@/components/PendingTasks";
import ProblemList from "@/components/ProblemList";
import Photo from "@/components/Photo";
import ProgressBar from "@/components/ProgressBar";
import QuickActions from "@/components/QuickActions";
import NowAction from "@/components/NowAction";
import QuoteCard from "@/components/QuoteCard";
import ShareList from "@/components/ShareList";
import StartNextTask from "@/components/StartNextTask";
import TaskList from "@/components/TaskList";
import { getDb } from "@/lib/db";
import { ensureWeek, getWeekPlan, listCommitments, upcomingLimit } from "@/lib/db/commitments";
import { storedLatestWeekReview } from "@/lib/db/coachReviews";
import { listGoals } from "@/lib/db/goals";
import { ensureListWeeks, listsThisWeek } from "@/lib/db/lists";
import { generateInstances } from "@/lib/db/recurrence";
import { getSettings } from "@/lib/db/settings";
import { dayStarts } from "@/lib/db/shares";
import { getXpSummary } from "@/lib/db/xp";
import { dayUsage, doneMinutes, remainingMinutes, weekCapacity } from "@/lib/domain/capacity";
import { recommendNow } from "@/lib/planning/now";
import { autoPickMessage, checkInFor, weekLine } from "@/lib/domain/commitments";
import { addDays, weekStart } from "@/lib/domain/dates";
import { todayProgress, weekDays } from "@/lib/domain/dayProgress";
import { formatDuration } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { quoteIndex, timeLeft } from "@/lib/domain/quotes";
import { dayShare, sharedGoals } from "@/lib/domain/shares";
import { todayItems } from "@/lib/domain/lists";
import { glanceGoals, isDone, nextTask, tasksFor, weekSummary } from "@/lib/domain/tasks";
import { getAreaLookup, getAreas, getHeroImageId } from "@/lib/server/data";
import { getToday } from "@/lib/today";

const label = "eyebrow";

export default async function Home() {
  const today = await getToday();
  const db = getDb();
  await generateInstances(db, today); // today's repeating tasks exist as real rows before the page reads them
  await getSettings(db); // sets the week start before the week is opened
  await ensureListWeeks(db, today); // a pasted problem list makes its own weekly goal, before the week is opened
  const plan = await ensureWeek(db, today); // closes past weeks and opens this one with its earned limit
  const [goals, settings, hero, xp, areas, allAreas, commitments] = await Promise.all([listGoals(db), getSettings(db), getHeroImageId(), getXpSummary(db, today), getAreaLookup(), getAreas(), listCommitments(db, plan.weekStart)]);
  const tasks = tasksFor(goals, today);
  // The coach's last weekly verdict (written when the review page opens) stays on Home until the week after it is chosen.
  const coach = await storedLatestWeekReview(db);
  const coachNext = coach ? await getWeekPlan(db, addDays(coach.periodStart, 7)) : null;
  const showCoach = coach != null && (!coachNext || coachNext.provisional || coachNext.autoPicked);
  const promisedIds = commitments.map((c) => c.goalId);
  const promised = new Set(promisedIds.filter((id): id is number => id != null));
  // The week's promises are weekly goals; today's check-in is the routine sessions plus any other tasks.
  const byId = new Map(goals.map((g) => [g.id, g]));
  const promiseGoals = promisedIds.map((id) => (id == null ? undefined : byId.get(id))).filter((g): g is (typeof goals)[number] => g != null);
  const openPromises = promiseGoals.filter((g) => g.status === "planned" || g.status === "in_progress");
  const { routines, tasks: otherTasks } = checkInFor(goals, today);
  const openRoutines = routines.filter((t) => !isDone(t) && t.status !== "skipped");
  const asItem = (t: (typeof tasks)[number]) => ({ id: t.id, title: t.title, estMinutes: t.estMinutes, target: t.target, done: isDone(t), skipped: t.status === "skipped", priority: t.priority });
  const asGoal = (g: (typeof goals)[number]) => ({ ...asItem(g), estMinutes: 0 });
  // The app divides the week's counted goals into today's share, so they never have to be planned by hand.
  const counted = sharedGoals(goals, today);
  const lists = await listsThisWeek(db, today);
  const listGoalIds = new Set(lists.map((l) => l.weekGoalId));
  // A list's weekly goal shows even when only one problem is left to do.
  const listWeekGoals = goals.filter((g) => listGoalIds.has(g.id) && g.status !== "dropped");
  const starts = await dayStarts(db, [...counted.filter((g) => !listGoalIds.has(g.id)), ...listWeekGoals], today);
  const todayLists = lists.flatMap((l) => {
    const g = listWeekGoals.find((c) => c.id === l.weekGoalId);
    const share = g && dayShare(g, starts.get(g.id) ?? g.current, today);
    if (!g || !share) return [];
    const problems = todayItems(l.items, share.share, today).map((p) => ({ number: p.number, topic: p.topic, done: p.doneOn != null }));
    return [{ listId: l.id, weekGoalId: g.id, title: g.title, current: g.current, target: g.target, leftover: share.leftover, problems }];
  });
  const shares = counted.filter((g) => !listGoalIds.has(g.id)).flatMap((g) => {
    const startCurrent = starts.get(g.id) ?? g.current;
    const share = dayShare(g, startCurrent, today);
    return share ? [{ ...share, id: g.id, title: g.title, current: g.current, target: g.target, unit: g.unit, startCurrent }] : [];
  });
  const dayDone = todayProgress(goals, today, { problems: todayLists.flatMap((l) => l.problems), shares });
  const showPicker = plan.provisional && plan.closedAt == null;
  const weekEndDay = plan.weekEnd;
  const pickPool = showPicker
    ? goals
        .filter((g) => g.horizon === "week" && g.endDate >= plan.weekStart && g.endDate <= weekEndDay && (g.status === "planned" || g.status === "in_progress"))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        .map((g) => ({ id: g.id, title: g.title, estMinutes: g.estMinutes, date: g.endDate, checked: promised.has(g.id) }))
    : [];
  // Nothing to plan this week (a weekend before the first plan, say): offer next week's picker here, not only on Review.
  const nextWs = addDays(plan.weekEnd, 1);
  const nextPlan = commitments.length === 0 && pickPool.length === 0 ? await getWeekPlan(db, nextWs) : null;
  const nextPool =
    commitments.length === 0 && pickPool.length === 0 && (!nextPlan || nextPlan.provisional)
      ? goals.filter((g) => g.horizon === "week" && g.endDate >= nextWs && g.endDate <= addDays(nextWs, 6) && (g.status === "planned" || g.status === "in_progress"))
      : [];
  const nextLimit = nextPool.length ? await upcomingLimit(db, nextWs) : 0;
  const nextPromised = nextPool.length ? new Set((await listCommitments(db, nextWs)).map((c) => c.goalId)) : new Set<number | null>();
  const nextPick = nextPool
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((g) => ({ id: g.id, title: g.title, estMinutes: g.estMinutes, date: g.endDate, checked: nextPromised.size === 0 || nextPromised.has(g.id) }));
  const doneToday = tasks.reduce((sum, t) => sum + doneMinutes(t), 0);
  const pick = recommendNow(goals, today, { freeMinutes: settings.dailyCapacityMinutes - doneToday });
  const next = pick?.task ?? nextTask(goals, today);
  const open = tasks.filter((t) => !isDone(t));
  const usage = dayUsage(goals, today, settings.dailyCapacityMinutes);
  const remaining = open.reduce((s, t) => s + remainingMinutes(t), 0);
  const overToday = usage.planned - settings.dailyCapacityMinutes;
  const week = weekSummary(goals, today);
  const cap = weekCapacity(goals, weekStart(today), settings.weeklyCapacityMinutes);
  const hidden = new Set(allAreas.filter((a) => !a.active).map((a) => a.id)); // a hidden life area stays out of the Home glance
  const glance = glanceGoals(goals.filter((g) => g.lifeAreaId == null || !hidden.has(g.lifeAreaId)), today);
  const arrow = week.status === "ahead" ? "↑ " : week.status === "behind" ? "↓ " : "";
  const showStreak = settings.gamification && settings.streakEnabled;
  const isNew = goals.length === 0; // nothing to show yet: explain the app and start the first goal instead of empty widgets
  const streakToday = xp.history.some((h) => h.day === today);

  return (
    <main className="md:p-s4">
      {/* The mantra: identity, not analytics. */}
      <section className="relative isolate flex min-h-[200px] flex-col justify-end gap-2 overflow-hidden bg-[#1a1613] p-s3 text-white md:min-h-[200px] md:rounded-2xl">
        {hero != null && <div className="absolute inset-0 -z-10"><Photo id={hero} shape="landscape" className="h-full w-full" /></div>}
        <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-black/35" />
        <Link href="/settings" aria-label="Settings" className="absolute right-s3 top-s3 md:hidden"><Settings size={20} strokeWidth={1.5} /></Link>
        <h1 className="max-w-2xl whitespace-pre-line text-2xl font-semibold leading-tight md:text-4xl">{settings.mantra}</h1>
        <p className="text-sm text-white/85">
          Today · {open.length === 0 ? (tasks.length ? "all done" : "nothing planned") : `${formatDuration(remaining)} remaining`}
        </p>
      </section>

      {isNew && <Welcome areas={allAreas.filter((a) => a.active)} />}

      {!isNew && showCoach && coach && (
        <div className="mx-s2 mt-s2 md:mx-0"><CoachReviewCard review={coach} /></div>
      )}

      {!isNew && showPicker && pickPool.length > 0 && (
        <div className="mx-s2 mt-s2 md:mx-0">
          <WeekPicker key={plan.weekStart} weekStart={plan.weekStart} limit={plan.limit} capacityMinutes={settings.weeklyCapacityMinutes} pool={pickPool} />
        </div>
      )}

      {!isNew && nextPick.length > 0 && (
        <div className="mx-s2 mt-s2 md:mx-0">
          <WeekPicker key={nextWs} weekStart={nextWs} limit={nextLimit} capacityMinutes={settings.weeklyCapacityMinutes} pool={nextPick} heading={nextLimit > 0 ? `Choose your ${nextLimit} for next week` : "Choose next week's goals"} />
        </div>
      )}

      {/* Today on the left; the week's bar with its promises under it; capacity and streak as before. */}
      {!isNew && <div className="mx-s2 mt-s2 grid grid-cols-1 gap-s2 md:mx-0 md:grid-cols-[1.7fr_1fr_1fr]">
        <section className="rounded-2xl bg-surface p-s2 md:row-span-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl">Today <span className="font-sans text-sm text-muted">{openRoutines.length} routine{openRoutines.length === 1 ? "" : "s"} to go</span></h2>
            <AddToggle horizon="day" label="Add a task for today" areas={allAreas.filter((a) => a.active)} />
          </div>
          {dayDone.total > 0 && (
            <div className="my-2 space-y-2">
              <p className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">{dayDone.done} of {dayDone.total} done today</span>
                <span className="tabular-nums text-muted">{Math.round(dayDone.fraction * 100)}%</span>
              </p>
              <ProgressBar value={dayDone.fraction} />
            </div>
          )}
          <TaskList key={`r${routines.map((t) => `${t.id}:${t.status}`).join()}`} compact notDone tasks={routines.map(asItem)} empty="No routines today." />
          {todayLists.map((l) => <ProblemList key={l.listId} list={l} />)}
          {shares.length > 0 && <ShareList shares={shares} />}
          {otherTasks.length > 0 && <TaskList key={`t${otherTasks.map((t) => `${t.id}:${t.status}`).join()}`} compact tasks={otherTasks.map(asItem)} />}
          <PendingTasks date={today} />
          {routines.length > 0 && <div className="mt-s1"><CloseToday day={today} open={openRoutines.length} /></div>}
          <div className="mt-s1 flex flex-wrap items-center gap-x-s2 gap-y-1">
            <StartNextTask className="w-full sm:w-auto" label={next ? `Start focus · ${next.title}` : "Start focus"} next={next && { id: next.id, title: next.title, actualMinutes: next.actualMinutes, target: next.target }} />
            {overToday > 0 && <p className="text-xs font-medium text-behind">Over today's capacity by {formatDuration(overToday)}</p>}
          </div>
          {pick && <NowAction headline={pick.headline} reasons={pick.reasons} />}
        </section>

        <div className="grid grid-cols-2 gap-s2 md:contents">
          <section className="col-span-2 rounded-2xl bg-surface p-s2 md:col-span-1 md:row-span-2">
            <p className={label}>This week</p>
            {week.count === 0 ? (
              <p className="mt-2 text-sm text-muted">No goals planned for this week yet.</p>
            ) : (
              <div className="mt-2 space-y-2">
                <p className="font-heading text-3xl leading-none">{Math.round(week.progress * 100)}%<span className="ml-1.5 font-sans text-xs text-muted">of weekly goals</span></p>
                <p className="text-xs text-muted">{Math.round(week.elapsed * 100)}% of the week elapsed</p>
                <ProgressBar value={week.progress} marker={week.elapsed} />
                <p className="text-sm font-medium"><span className="mr-0.5">{arrow}</span><PaceBadge status={week.status} delta={week.delta} /></p>
              </div>
            )}
            <div className="mt-s2"><WeekDays days={weekDays(goals, today)} today={today} /></div>
            {/* The promises live under the week's bar: they are what the bar measures. */}
            {(commitments.length > 0 || showPicker) && <div className="mt-s2 border-t border-border pt-s2">
              <h2 className="text-lg">Promises <span className="font-sans text-sm text-muted">{openPromises.length} to go</span></h2>
              <p className="text-xs font-medium">{weekLine(goals, promisedIds)}</p>
              {plan.autoPicked && <p className="text-xs text-muted">{autoPickMessage(commitments.length)}</p>}
              <TaskList key={`p${promiseGoals.map((g) => `${g.id}:${g.status}`).join()}`} compact tasks={promiseGoals.map(asGoal)} empty={showPicker ? "Choose this week's goals above." : "No promises this week."} />
            </div>}
          </section>

          <section className="rounded-2xl bg-surface p-s2">
            <p className={label}>Capacity</p>
            <dl className="mt-2 space-y-1 text-sm">
              <div className="flex justify-between gap-2"><dt className="text-muted">Planned</dt><dd className="tabular-nums">{formatDuration(cap.planned)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Available</dt><dd className="tabular-nums">{formatDuration(cap.available)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Of</dt><dd className="tabular-nums">{formatDuration(settings.weeklyCapacityMinutes)}</dd></div>
            </dl>
            {cap.over > 0 && <p className="mt-2 text-xs font-medium text-behind">Over by {formatDuration(cap.over)}</p>}
          </section>
        </div>

        {showStreak && (
          <Link href="/progress" className="flex items-center gap-3 rounded-2xl bg-[#fbeee0] p-s2 md:col-start-3 md:self-start">
            <Flame size={28} strokeWidth={1.5} className={xp.streak > 0 ? "shrink-0 text-[#e8590c]" : "shrink-0 text-muted"} aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-heading text-xl leading-tight">{xp.streak} day streak</p>
              <p className="text-xs text-muted">{streakToday ? "Today counts. Keep it going." : xp.streak > 0 ? "Finish a task today to keep it." : "Finish a task today to start one."}</p>
            </div>
            <ChevronRight size={18} strokeWidth={1.5} className="shrink-0 text-muted" aria-hidden />
          </Link>
        )}
      </div>}

      {glance.length > 0 && (
        <section className="px-s2 pt-s3 md:px-0">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl">Goals at a glance</h2>
            <Link href="/goals" className="text-sm text-muted underline-offset-4 hover:underline">View all</Link>
          </div>
          <div className="-mx-s2 mt-s1 flex snap-x scroll-px-s2 gap-s2 overflow-x-auto px-s2 pb-1 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0">
            {glance.map((g) => {
              const p = pace(g, today);
              return (
                <Link key={g.id} href={`/goals/${g.id}`} className="flex min-w-[17rem] shrink-0 snap-start items-center gap-3 rounded-xl bg-surface p-2.5 md:min-w-0">
                  <Photo id={areas.imageId(g)} label={areas.name(g)} shape="square" className="h-16 w-16 shrink-0 rounded-lg" />
                  <div className="min-w-0 space-y-1">
                    <p className="line-clamp-2 text-sm font-medium leading-snug">{g.title}</p>
                    <p className="text-xs tabular-nums text-muted">{Math.round(g.progress * 100)}%</p>
                    <PaceBadge status={p.status} delta={p.delta} />
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {!isNew && <div className="mx-s2 mt-s3 grid gap-s2 md:mx-0 lg:grid-cols-[1.7fr_1fr]">
        <QuickActions
          areas={allAreas.filter((a) => a.active)}
          tasks={open.map((t) => ({ id: t.id, title: t.title, actualMinutes: t.actualMinutes }))}
          goals={goals.filter((g) => g.status !== "dropped" && g.status !== "completed").map((g) => ({ id: g.id, title: g.title }))}
        />
        <QuoteCard quotes={settings.quotes} start={quoteIndex(settings.quotes, today)} weekLeft={timeLeft(today).week} yearLeft={timeLeft(today).year} />
      </div>}
    </main>
  );
}
