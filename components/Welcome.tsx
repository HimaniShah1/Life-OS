"use client";
import { ArrowRight } from "lucide-react";
import { useState } from "react";
import type { LifeArea } from "@/lib/domain/types";
import NewGoal from "./NewGoal";

const STEPS = [
  { n: "1", title: "Say what you want", body: "One goal and a target date. Something like \"do 10 full pushups\" or \"learn SQL\"." },
  { n: "2", title: "Get a plan", body: "Answer a few questions about where you are now. You get milestones and a weekly routine you can edit." },
  { n: "3", title: "Follow today", body: "Home shows what to do now. Log what you did, and your pace shows whether you are on track." },
];

const EXAMPLES = [
  { title: "Do 10 full pushups", days: 60 },
  { title: "Learn SQL well enough to use it at work", days: 90 },
  { title: "Run 5 km without stopping", days: 60 },
];

/** Shown on Home until the first goal exists. Explains the app in three steps and starts the first goal. */
export default function Welcome({ areas }: { areas: LifeArea[] }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const start = (t: string) => { setTitle(t); setOpen(true); };
  return (
    <section aria-label="Welcome" className="mx-s2 mt-s2 space-y-s3 rounded-2xl bg-surface p-s3 md:mx-0">
      <div>
        <p className="eyebrow">Welcome</p>
        <h2 className="mt-1 text-2xl md:text-3xl">Turn one goal into a plan you can follow</h2>
        <p className="mt-2 max-w-xl text-sm text-muted">Life OS helps you reach goals that take weeks or months. You say what you want. It builds the plan, tells you what to do each day, and checks whether you are on pace.</p>
      </div>

      <ol className="grid gap-s2 md:grid-cols-3">
        {STEPS.map((s) => (
          <li key={s.n} className="rounded-xl bg-bg p-s2">
            <p className="font-heading text-2xl leading-none text-muted">{s.n}</p>
            <p className="mt-2 text-sm font-medium">{s.title}</p>
            <p className="mt-1 text-sm text-muted">{s.body}</p>
          </li>
        ))}
      </ol>

      <div className="space-y-2">
        <button type="button" onClick={() => start("")} className="inline-flex items-center gap-2 rounded-full bg-text px-6 py-3 text-sm font-medium text-surface">
          Add your first goal <ArrowRight size={16} strokeWidth={1.5} />
        </button>
        <div>
          <p className="text-xs text-muted">Or start from an example</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {EXAMPLES.map((e) => (
              <button key={e.title} type="button" onClick={() => start(e.title)} className="rounded-full border border-border px-3 py-1.5 text-xs hover:border-text">{e.title}</button>
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted">Your first goal needs a few minutes. Everything the plan suggests can be changed before you accept it.</p>
      <NewGoal open={open} onClose={() => setOpen(false)} horizon="month" areas={areas} initialTitle={title} initialDays={EXAMPLES.find((e) => e.title === title)?.days ?? 90} />
    </section>
  );
}
