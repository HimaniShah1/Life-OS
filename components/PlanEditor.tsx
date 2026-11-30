"use client";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { formatDuration } from "@/lib/domain/format";
import { mutate } from "@/lib/mutate";
import { getModule } from "@/lib/modules";
import { fitMessage, fitPlan, type Commitment } from "@/lib/planning/fit";
import { dateVerdict, rescalePlan } from "@/lib/planning/ai";
import { generatePlan } from "@/lib/planning/generate";
import { label as dateLabel } from "@/lib/domain/dates";
import type { GeneratedPlan, PlanInput } from "@/lib/planning/types";

const field = "w-full rounded-lg border border-border bg-surface px-2.5 py-2 text-base outline-none focus:border-text md:text-sm";

export interface PlanSeed extends PlanInput { lifeAreaId: number | null }

/** The generated plan, open for editing. Nothing is saved until Accept. */
export default function PlanEditor({ seed, onBack, onClose }: { seed: PlanSeed; onBack: () => void; onClose: () => void }) {
  const [loaded, setLoaded] = useState<{ plan: GeneratedPlan; source: "ai" | "template" } | null>(null);
  const [failed, setFailed] = useState("");
  const [attempt, setAttempt] = useState(0);
  const template = () => { const { lifeAreaId: _a, ...input } = seed; setFailed(""); setLoaded({ plan: generatePlan(input), source: "template" }); };

  useEffect(() => {
    let stale = false;
    const { lifeAreaId: _a, ...input } = seed;
    setFailed("");
    // Offline there is no AI, so the basic template is the only plan on offer, and it is labelled as such.
    if (!navigator.onLine) { setLoaded({ plan: generatePlan(input), source: "template" }); return; }
    fetch("/api/plans/suggest", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), redirect: "manual" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("The planner is not reachable right now."))))
      .then((d: { source: "ai" | "unavailable"; plan?: GeneratedPlan; error?: string }) => {
        if (stale) return;
        if (d.source === "ai" && d.plan) setLoaded({ plan: d.plan, source: "ai" });
        else setFailed(d.error && /binding/i.test(d.error) ? "The AI planner is not available here. It only runs on the deployed site." : "The planner could not put a plan together this time.");
      })
      .catch((e: Error) => { if (!stale) setFailed(e.message); });
    return () => { stale = true; };
  }, [seed, attempt]);

  if (failed) {
    return (
      <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
        <div role="alert" onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-s2 rounded-t-2xl bg-bg p-s3 md:rounded-2xl">
          <p className="eyebrow">Planning</p>
          <h2 className="text-2xl">I could not build your plan</h2>
          <p className="text-sm text-muted">{failed} Try again, or start from a basic template. The template is generic, so check the weekly time before you accept it.</p>
          <div className="flex flex-wrap items-center gap-s2">
            <button type="button" onClick={() => { setFailed(""); setAttempt((n) => n + 1); }} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface">Try again</button>
            <button type="button" onClick={template} className="rounded-full border border-border px-5 py-2.5 text-sm">Use a basic template</button>
            <button type="button" onClick={onBack} className="ml-auto text-sm text-muted">Back</button>
          </div>
        </div>
      </div>
    );
  }

  if (!loaded) {
    return (
      <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
        <div role="status" onClick={(e) => e.stopPropagation()} className="w-full max-w-md rounded-t-2xl bg-bg p-s4 text-center md:rounded-2xl">
          <p className="eyebrow">Planning</p>
          <h2 className="mt-1 text-2xl">Building your plan</h2>
          <p className="mt-2 text-sm text-muted">Working out how long it should take from where you are now. This can take up to half a minute.</p>
        </div>
      </div>
    );
  }
  return <PlanBody seed={seed} initial={loaded.plan} source={loaded.source} onBack={onBack} onClose={onClose} />;
}

function PlanBody({ seed, initial, source, onBack, onClose }: { seed: PlanSeed; initial: GeneratedPlan; source: "ai" | "template"; onBack: () => void; onClose: () => void }) {
  const router = useRouter();
  const estimate = initial.suggestedTargetDate ?? null;
  const [plan, setPlan] = useState<GeneratedPlan>(initial);
  const [targetDate, setTargetDate] = useState(estimate ?? seed.targetDate);
  const usingOwn = estimate != null && targetDate !== estimate;
  const switchTarget = (to: string) => { setPlan((p) => rescalePlan(p, seed.startDate, targetDate, to)); setTargetDate(to); };
  const [ctx, setCtx] = useState<{ capacityMinutes: number; commitments: Commitment[] } | null>(null);
  const [showStrategy, setShowStrategy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let stale = false;
    fetch("/api/plans/context", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { capacityMinutes: number; commitments: Commitment[] } | null) => { if (!stale && d) setCtx(d); })
      .catch(() => undefined);
    return () => { stale = true; };
  }, []);

  const fit = useMemo(
    () => (ctx ? fitPlan({ systems: plan.systems, milestones: plan.milestones, startDate: seed.startDate, targetDate, existing: ctx.commitments, capacityMinutes: ctx.capacityMinutes, budgetMinutes: seed.budgetMinutes }) : null),
    [ctx, plan, seed, targetDate],
  );

  const setMs = (i: number, patch: Partial<GeneratedPlan["milestones"][number]>) => setPlan((p) => ({ ...p, milestones: p.milestones.map((m, j) => (j === i ? { ...m, ...patch } : m)) }));
  const setSys = (i: number, patch: Partial<GeneratedPlan["systems"][number]>) => setPlan((p) => ({ ...p, systems: p.systems.map((s, j) => (j === i ? { ...s, ...patch } : s)) }));
  const swap = (i: number, k: number) =>
    setPlan((p) => {
      const j = i + k;
      if (j < 0 || j >= p.milestones.length) return p;
      const ms = p.milestones.map((m) => ({ ...m }));
      // Reordering swaps the work, not the dates, so the timeline stays in order.
      const [a, b] = [ms[i], ms[j]];
      ms[i] = { ...b, dueDate: a.dueDate };
      ms[j] = { ...a, dueDate: b.dueDate };
      return { ...p, milestones: ms };
    });

  async function accept() {
    if (busy) return;
    setBusy(true);
    setError("");
    const opId = crypto.randomUUID();
    const res = await mutate({
      method: "POST", url: "/api/plans", id: opId,
      body: {
        title: seed.title, moduleKey: plan.moduleKey, lifeAreaId: seed.lifeAreaId, level: seed.level, context: seed.context, constraints: seed.constraints,
        startDate: seed.startDate, targetDate, strategy: plan.strategy, doneWhen: plan.doneWhen, metrics: plan.metrics,
        milestones: plan.milestones.filter((m) => m.title.trim()).map(({ title, dueDate, estMinutes }) => ({ title, dueDate, estMinutes })),
        systems: plan.systems.filter((s) => s.title.trim()).map(({ title, perWeek, minutes, enabled }) => ({ title, perWeek, minutes, enabled })),
        clientOpId: opId,
      },
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onClose();
    if (res.queued) return router.refresh();
    try {
      const all = (await (await fetch("/api/goals", { cache: "no-store" })).json()) as { id: number; title: string; parentId: number | null }[];
      const made = all.filter((g) => g.title === seed.title && g.parentId == null).sort((a, b) => b.id - a.id)[0];
      if (made) return router.push(`/goals/${made.id}`);
    } catch { /* fall through */ }
    router.refresh();
  }

  const mod = getModule(plan.moduleKey);
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 md:items-center" onClick={onClose}>
      <div role="dialog" aria-label="Suggested plan" onClick={(e) => e.stopPropagation()} className="max-h-dvh w-full max-w-2xl space-y-s3 overflow-y-auto rounded-t-2xl bg-bg p-s3 pb-s4 md:rounded-2xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="eyebrow">Suggested plan · {mod.name}</p>
            <h2 className="mt-1 text-2xl">{seed.title}</h2>
            <p className="mt-1 text-sm text-muted">A starting point, not a rule. Change anything, then accept.</p>
            {estimate && plan.weeks != null && (
              <div className="mt-2 rounded-xl bg-surface p-2.5 text-sm">
                <p><span className="font-medium">About {plan.weeks} week{plan.weeks === 1 ? "" : "s"}</span> from where you are now, finishing {dateLabel(estimate)}.</p>
                {seed.targetDate !== estimate && (
                  <p className="mt-1 text-muted">
                    {usingOwn ? `Using your date, ${dateLabel(seed.targetDate)}.` : `You asked for ${dateLabel(seed.targetDate)}.`}{" "}
                    {(() => { const v = dateVerdict(seed.startDate, seed.targetDate, plan.weeks!); return v.kind === "sooner" ? `That is about ${v.weeks} week${v.weeks === 1 ? "" : "s"} sooner than this usually takes, so it will be tight. ` : v.kind === "later" ? `That leaves about ${v.weeks} weeks more than needed. ` : ""; })()}
                    <button type="button" onClick={() => switchTarget(usingOwn ? estimate : seed.targetDate)} className="underline underline-offset-4">{usingOwn ? "Back to the estimate" : "Use my date instead"}</button>
                  </p>
                )}
              </div>
            )}
            {plan.note && <p className="mt-2 text-sm">{plan.note}</p>}
            {source === "template" && <p className="mt-1 text-xs text-muted">This is a generic template, not a plan built for your goal. Check the weekly time before you accept.</p>}
          </div>
          <button type="button" aria-label="Close" onClick={onClose}><X size={20} strokeWidth={1.5} /></button>
        </div>

        {fit && (
          <div role="status" className={`rounded-xl p-s2 text-sm ${fit.ok ? "bg-surface text-text" : "bg-behind/10 text-text"}`}>
            <p className={fit.ok ? "" : "font-medium text-behind"}>{fitMessage(fit)}</p>
            {!fit.ok && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
                {fit.suggestions.map((s) => <li key={s}>{s}</li>)}
              </ul>
            )}
          </div>
        )}

        <section>
          <button type="button" onClick={() => setShowStrategy((v) => !v)} aria-expanded={showStrategy} className="eyebrow">{showStrategy ? "Hide" : "Show"} the strategy</button>
          {showStrategy && (
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
              {plan.strategy.map((s) => <li key={s.title}><span className="font-medium">{s.title}.</span> <span className="text-muted">{s.detail}</span></li>)}
            </ol>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex items-baseline justify-between"><h3 className="text-lg">Milestones</h3><span className="text-xs text-muted">{plan.milestones.length}</span></div>
          <ul className="space-y-2">
            {plan.milestones.map((m, i) => (
              <li key={m.id} className="grid grid-cols-[1fr_auto] gap-2 rounded-xl bg-surface p-2.5 md:grid-cols-[1fr_9.5rem_7rem_auto]">
                <input aria-label={`Milestone ${i + 1} title`} value={m.title} onChange={(e) => setMs(i, { title: e.target.value })} className={`${field} col-span-2 md:col-span-1`} />
                <input aria-label="Due date" type="date" value={m.dueDate} min={seed.startDate} max={targetDate} onChange={(e) => e.target.value && setMs(i, { dueDate: e.target.value })} className={field} />
                <label className="flex items-center gap-1 text-xs text-muted"><span className="sr-only">Minutes of effort</span>
                  <input type="number" inputMode="numeric" min="0" step="15" value={m.estMinutes} onChange={(e) => setMs(i, { estMinutes: Math.max(0, Math.round(Number(e.target.value) || 0)) })} className={field} /> min
                </label>
                <div className="flex items-center gap-1 justify-self-end">
                  <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => swap(i, -1)} className="p-1.5 text-muted disabled:opacity-30"><ArrowUp size={16} strokeWidth={1.5} /></button>
                  <button type="button" aria-label="Move down" disabled={i === plan.milestones.length - 1} onClick={() => swap(i, 1)} className="p-1.5 text-muted disabled:opacity-30"><ArrowDown size={16} strokeWidth={1.5} /></button>
                  <button type="button" aria-label="Remove milestone" onClick={() => setPlan((p) => ({ ...p, milestones: p.milestones.filter((_, j) => j !== i) }))} className="p-1.5 text-muted hover:text-behind"><Trash2 size={16} strokeWidth={1.5} /></button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setPlan((p) => ({ ...p, milestones: [...p.milestones, { id: crypto.randomUUID(), title: "", dueDate: targetDate, estMinutes: 15 }] }))} className="flex items-center gap-1 text-sm text-muted underline-offset-4 hover:underline"><Plus size={14} /> Add a milestone</button>
        </section>

        <section className="space-y-2">
          <div className="flex items-baseline justify-between"><h3 className="text-lg">Every week</h3>{fit && <span className="text-xs text-muted">{formatDuration(fit.systemsWeekly)} a week</span>}</div>
          <ul className="space-y-2">
            {plan.systems.map((s, i) => (
              <li key={s.id} className={`grid grid-cols-[auto_1fr] items-center gap-2 rounded-xl bg-surface p-2.5 md:grid-cols-[auto_1fr_5.5rem_5.5rem_auto] ${s.enabled ? "" : "opacity-60"}`}>
                <input type="checkbox" aria-label={`Keep ${s.title || "this system"}`} checked={s.enabled} onChange={(e) => setSys(i, { enabled: e.target.checked })} className="h-5 w-5" />
                <input aria-label="System title" value={s.title} onChange={(e) => setSys(i, { title: e.target.value })} className={field} />
                <label className="col-start-2 flex items-center gap-1 text-xs text-muted md:col-start-auto"><span className="sr-only">Times a week</span>
                  <select value={s.perWeek} onChange={(e) => setSys(i, { perWeek: Number(e.target.value) })} className={field}>{[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n}</option>)}</select> a week
                </label>
                <label className="col-start-2 flex items-center gap-1 text-xs text-muted md:col-start-auto"><span className="sr-only">Minutes each time</span>
                  <input type="number" inputMode="numeric" min="0" step="5" value={s.minutes} onChange={(e) => setSys(i, { minutes: Math.max(0, Math.round(Number(e.target.value) || 0)) })} className={field} /> min
                </label>
                <button type="button" aria-label="Remove system" onClick={() => setPlan((p) => ({ ...p, systems: p.systems.filter((_, j) => j !== i) }))} className="col-start-2 justify-self-end p-1.5 text-muted hover:text-behind md:col-start-auto"><Trash2 size={16} strokeWidth={1.5} /></button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setPlan((p) => ({ ...p, systems: [...p.systems, { id: crypto.randomUUID(), title: "", perWeek: 2, minutes: 30, enabled: true }] }))} className="flex items-center gap-1 text-sm text-muted underline-offset-4 hover:underline"><Plus size={14} /> Add something to do weekly</button>
        </section>

        {plan.doneWhen.length > 0 && (
          <p className="text-xs text-muted"><span className="font-medium text-text">Done when:</span> {plan.doneWhen.join(" · ")}</p>
        )}

        {error && <p role="alert" className="text-sm text-behind">{error}</p>}
        <div className="flex flex-wrap items-center gap-s2">
          <button type="button" onClick={accept} disabled={busy || (plan.milestones.length === 0 && plan.systems.length === 0)} className="rounded-full bg-text px-6 py-3 text-sm font-medium text-surface disabled:opacity-40">{busy ? "Creating" : "Accept plan"}</button>
          <button type="button" onClick={() => { setPlan(initial); setTargetDate(estimate ?? seed.targetDate); }} className="text-sm text-muted underline underline-offset-4">Reset to suggestion</button>
          <button type="button" onClick={onBack} className="text-sm text-muted underline underline-offset-4">Back</button>
        </div>
      </div>
    </div>
  );
}
