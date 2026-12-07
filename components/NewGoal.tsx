"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getClientToday } from "@/lib/clientDate";
import { addDays } from "@/lib/domain/dates";
import { defaultDates } from "@/lib/domain/quickadd";
import type { Horizon, LifeArea } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";
import { MODULES, moduleForArea } from "@/lib/modules";
import type { Level } from "@/lib/planning/types";
import PlanEditor, { type PlanSeed } from "./PlanEditor";
import PriorityPicker from "./PriorityPicker";

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 7]] as const;
const input = "mt-1 w-full rounded-lg border border-border bg-surface px-3 py-3 text-base outline-none focus:border-text md:text-sm";

type Repeat = "none" | "daily" | "weekdays" | "weekly" | "monthly";

/** A short sheet: what, which part of life, how far out, from when to when. Milestones come after, on the goal page. */
export default function NewGoal({ open, onClose, horizon: startHorizon = "year", areas, initialTitle = "", initialDays }: { open: boolean; onClose: () => void; horizon?: Horizon; areas: LifeArea[]; initialTitle?: string; /** Preset the target date to this many days from today. */ initialDays?: number }) {
  if (!open) return null;
  return <Sheet key={`${startHorizon}|${initialTitle}`} onClose={onClose} startHorizon={startHorizon} areas={areas} initialTitle={initialTitle} initialDays={initialDays} />;
}

function Sheet({ onClose, startHorizon, areas, initialTitle, initialDays }: { onClose: () => void; startHorizon: Horizon; areas: LifeArea[]; initialTitle: string; initialDays?: number }) {
  const router = useRouter();
  const [title, setTitle] = useState(initialTitle);
  const [areaId, setAreaId] = useState(String(areas.find((a) => a.active)?.id ?? ""));
  const [horizon, setHorizon] = useState<Horizon>(startHorizon);
  const [start, setStart] = useState<string | null>(null); // null until the user picks a date
  const [due, setDue] = useState<string | null>(() => (initialDays ? addDays(getClientToday(), initialDays) : null));
  const [minutes, setMinutes] = useState("");
  const [priority, setPriority] = useState(0);
  const [count, setCount] = useState("");
  const [unit, setUnit] = useState("");
  const [repeat, setRepeat] = useState<Repeat>("none");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [more, setMore] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const [moduleKey, setModuleKey] = useState<string | null>(null); // null follows the life area
  const [level, setLevel] = useState<Level>("some");
  const [context, setContext] = useState("");
  const [budget, setBudget] = useState("");
  const [seed, setSeed] = useState<PlanSeed | null>(null);
  const [questions, setQuestions] = useState<string[] | null>(null);
  const [answers, setAnswers] = useState<string[]>([]);
  const [asking, setAsking] = useState(false);

  const dates = defaultDates(horizon, getClientToday());
  const startDate = start ?? dates.startDate;
  const endDate = horizon === "day" ? startDate : due ?? dates.endDate;

  const areaName = areas.find((a) => String(a.id) === areaId)?.name;
  const chosenModule = moduleKey ?? moduleForArea(areaName).key;
  const canPlan = (horizon === "year" || horizon === "month") && repeat === "none";

  function baseSeed(extraContext = ""): PlanSeed | null {
    const t = title.trim();
    if (!t) return null;
    // A plan starts today unless a start date was picked: there is no point scheduling work in the past.
    const planStart = start ?? getClientToday();
    if (endDate < planStart) { setError("The target date is before the start. Pick a later date."); return null; }
    setError("");
    const ctx = [context.trim(), extraContext].filter(Boolean).join("\n").slice(0, 2000);
    return { title: t, moduleKey: chosenModule, lifeAreaId: areaId ? Number(areaId) : null, startDate: planStart, targetDate: endDate, level, context: ctx, constraints: "", budgetMinutes: budget ? Math.round(Number(budget) * 60) : null };
  }

  /** Ask the planner what it needs to know first. Offline, slow or failed: skip straight to the plan. */
  async function planIt() {
    const s = baseSeed();
    if (!s || asking) return;
    if (!navigator.onLine) return setSeed(s);
    setAsking(true);
    try {
      const { lifeAreaId: _a, ...input } = s;
      const res = await fetch("/api/plans/clarify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), redirect: "manual" });
      const qs = res.ok ? ((await res.json()) as { questions: string[] }).questions : [];
      if (qs.length) { setQuestions(qs); setAnswers(qs.map(() => "")); } else setSeed(s);
    } catch {
      setSeed(s);
    } finally {
      setAsking(false);
    }
  }

  function answered() {
    const lines = (questions ?? []).map((q, i) => (answers[i]?.trim() ? `${q} ${answers[i].trim()}` : "")).filter(Boolean);
    const s = baseSeed(lines.join("\n"));
    if (s) setSeed(s);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy.current) return;
    if (endDate < startDate) return setError("The target date is before the start. Pick a later date.");
    busy.current = true;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({
      method: "POST",
      url: "/api/goals",
      id,
      body: {
        title: t, horizon, lifeAreaId: areaId ? Number(areaId) : null, clientOpId: id, startDate, endDate,
        ...(minutes ? { estMinutes: Math.round(Number(minutes)) } : {}),
        ...(horizon === "day" && priority ? { priority } : {}),
        ...(horizon === "week" && Number(count) > 0 ? { target: Number(count), unit: unit.trim() } : {}),
        ...(horizon === "day" && repeat !== "none" ? { repeat: { frequency: repeat, weekdays: repeat === "weekdays" ? days : repeat === "weekly" ? [new Date(`${startDate}T00:00:00Z`).getUTCDay() || 7] : undefined } } : {}),
      },
    });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    onClose();
    if (res.queued || repeat !== "none") return router.refresh();
    // Open the new goal so milestones can be added straight away.
    try {
      const all = (await (await fetch("/api/goals", { cache: "no-store" })).json()) as { id: number; title: string }[];
      const made = all.filter((g) => g.title === t).sort((a, b) => b.id - a.id)[0];
      if (made) return router.push(`/goals/${made.id}`);
    } catch { /* fall through to a refresh */ }
    router.refresh();
  }

  if (seed) return <PlanEditor seed={seed} onBack={() => setSeed(null)} onClose={onClose} />;

  if (questions) {
    return (
      <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
        <form role="dialog" aria-label="A few questions" onSubmit={(e) => { e.preventDefault(); answered(); }} onClick={(e) => e.stopPropagation()} className="max-h-dvh w-full max-w-md space-y-s3 overflow-y-auto rounded-t-2xl bg-bg p-s3 pb-s4 md:rounded-2xl">
          <div className="flex items-start justify-between">
            <div>
              <p className="eyebrow">Before I plan</p>
              <h2 className="mt-1 text-2xl">A few questions</h2>
              <p className="mt-1 text-sm text-muted">Short answers are fine. Skip any you do not know.</p>
            </div>
            <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
          </div>
          {questions.map((q, i) => (
            <label key={q} className="block text-sm font-medium">{q}
              <input value={answers[i] ?? ""} onChange={(e) => setAnswers((a) => a.map((x, j) => (j === i ? e.target.value : x)))} maxLength={300} className={input} />
            </label>
          ))}
          <div className="flex items-center gap-s2">
            <button className="rounded-full bg-text px-6 py-3 text-sm font-medium text-surface">Build my plan</button>
            <button type="button" onClick={() => setQuestions(null)} className="text-sm text-muted underline underline-offset-4">Back</button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <form role="dialog" aria-label="New goal" onSubmit={submit} onClick={(e) => e.stopPropagation()} className="max-h-dvh w-full max-w-md space-y-s3 overflow-y-auto rounded-t-2xl bg-bg p-s3 pb-s4 md:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">New goal</p>
            <h2 className="mt-1 text-2xl">What do you want to accomplish?</h2>
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>

        <label className="block text-sm font-medium">
          <span className="sr-only">Goal title</span>
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder="Become a backend engineer people rely on" className={input} />
        </label>

        <div className="grid grid-cols-2 gap-s2">
          <label className="block text-sm font-medium">Life area
            <select value={areaId} onChange={(e) => setAreaId(e.target.value)} className={input}>
              <option value="">None</option>
              {areas.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <div>
            <p className="text-sm font-medium">Level</p>
            <div role="radiogroup" aria-label="Level" className="mt-3 flex gap-s2 text-sm">
              {HORIZONS.map((h) => (
                <button key={h} type="button" role="radio" aria-checked={horizon === h} onClick={() => { setHorizon(h); setStart(null); setDue(null); if (h !== "day") setRepeat("none"); }} className={`-mb-px border-b-2 pb-1 capitalize ${horizon === h ? "border-text font-medium" : "border-transparent text-muted"}`}>
                  {h}
                </button>
              ))}
            </div>
          </div>
          <label className="block text-sm font-medium">Start date
            <input type="date" value={startDate} onChange={(e) => setStart(e.target.value || null)} className={input} />
          </label>
          <label className="block text-sm font-medium">Target date
            <input type="date" value={endDate} disabled={horizon === "day"} onChange={(e) => setDue(e.target.value || null)} className={`${input} disabled:opacity-50`} />
          </label>
        </div>

        {horizon === "week" && (
          <div>
            <div className="grid grid-cols-2 gap-s2">
              <label className="block text-sm font-medium">How many?
                <input type="number" inputMode="numeric" min="1" step="1" value={count} onChange={(e) => setCount(e.target.value)} placeholder="20" className={input} />
              </label>
              <label className="block text-sm font-medium">Of what?
                <input value={unit} onChange={(e) => setUnit(e.target.value)} maxLength={40} placeholder="problems" className={input} />
              </label>
            </div>
            <p className="mt-1 text-xs text-muted">Optional. With a number, each day gets its share under Today.</p>
          </div>
        )}

        {horizon === "day" && (
          <div className="space-y-1">
            <p className="text-sm font-medium">Priority</p>
            <PriorityPicker value={priority} onChange={setPriority} />
          </div>
        )}

        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more} className="text-sm text-muted underline underline-offset-4">{more ? "Fewer options" : canPlan ? "Plan options, time and repeat" : "Time and repeat"}</button>
        {more && (
          <div className="space-y-s2">
            {canPlan && (
              <>
                <label className="block text-sm font-medium">Plan type
                  <select value={chosenModule} onChange={(e) => setModuleKey(e.target.value)} className={input}>
                    {MODULES.map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium">Where are you now?
                  <select value={level} onChange={(e) => setLevel(e.target.value as Level)} className={input}>
                    <option value="starting">Just starting</option>
                    <option value="some">Some experience</option>
                    <option value="experienced">Experienced</option>
                  </select>
                </label>
                <label className="block text-sm font-medium">Context, if any
                  <textarea value={context} onChange={(e) => setContext(e.target.value)} rows={2} maxLength={2000} placeholder="What you have done so far, or what is in the way" className={input} />
                </label>
                <label className="block text-sm font-medium">Hours a week you can give this
                  <input type="number" inputMode="decimal" min="0" step="0.5" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="No limit" className={input} />
                </label>
              </>
            )}
            <label className="block text-sm font-medium">Estimated minutes
              <input type="number" inputMode="numeric" min="0" step="5" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="45" className={input} />
            </label>
            {horizon === "day" && (
              <div className="space-y-2">
                <label className="block text-sm font-medium">Repeat
                  <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)} className={input}>
                    <option value="none">Does not repeat</option>
                    <option value="daily">Every day</option>
                    <option value="weekdays">On chosen weekdays</option>
                    <option value="weekly">Once a week, on the start date's weekday</option>
                    <option value="monthly">Once a month, on the start date's day</option>
                  </select>
                </label>
                {repeat === "weekdays" && (
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Weekdays">
                    {DAYS.map(([n, d]) => (
                      <button key={d} type="button" aria-pressed={days.includes(d)} onClick={() => setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d]))} className={`rounded-full border px-3 py-1.5 text-xs ${days.includes(d) ? "border-text bg-text text-surface" : "border-border text-muted"}`}>{n}</button>
                    ))}
                  </div>
                )}
                {repeat !== "none" && <p className="text-xs text-muted">Each day gets its own task, so what you finish stays in your history.</p>}
              </div>
            )}
          </div>
        )}

        {error && <p role="alert" className="text-sm text-behind">{error}</p>}
        {canPlan ? (
          <div className="space-y-2">
            <button type="button" onClick={planIt} disabled={!title.trim() || asking} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">{asking ? "Thinking" : "Suggest a plan"}</button>
            <button disabled={!title.trim()} className="w-full py-2 text-sm text-muted underline underline-offset-4 disabled:opacity-40">Create goal without a plan</button>
          </div>
        ) : (
          <button disabled={!title.trim() || (repeat === "weekdays" && days.length === 0)} className="w-full rounded-full bg-text py-3 text-sm font-medium text-surface disabled:opacity-40">Create goal</button>
        )}
      </form>
    </div>
  );
}
