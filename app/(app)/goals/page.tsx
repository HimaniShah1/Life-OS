import Link from "next/link";
import { ClipboardList } from "lucide-react";
import AddToggle from "@/components/AddToggle";
import GoalRow from "@/components/GoalRow";
import HorizonTabs from "@/components/HorizonTabs";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { buildTree } from "@/lib/domain/progress";
import type { GoalNode, Horizon } from "@/lib/domain/types";
import { getToday } from "@/lib/today";

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const flatten = (nodes: GoalNode[]): GoalNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const { h } = await searchParams;
  const horizon: Horizon = HORIZONS.includes(h as Horizon) ? (h as Horizon) : "year";
  const today = await getToday();
  const nodes = flatten(buildTree(await listGoals(getDb()))).filter((n) => n.horizon === horizon);
  // Only list a goal at the top if its parent is not already on this tab.
  const ids = new Set(nodes.map((n) => n.id));
  const tops = nodes.filter((n) => n.parentId == null || !ids.has(n.parentId));
  const current = tops.filter((n) => n.startDate <= today && n.endDate >= today);
  const other = tops.filter((n) => !current.includes(n)).sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <main className="mx-auto max-w-3xl space-y-s2 p-s2 md:p-s4">
      <header className="flex items-center justify-between">
        <h1 className="text-3xl">Goals</h1>
        <div className="flex items-center gap-2">
          <Link href="/review" aria-label="Weekly review" className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface"><ClipboardList size={16} strokeWidth={1.5} /></Link>
          <AddToggle horizon={horizon} />
        </div>
      </header>
      <HorizonTabs active={horizon} />
      {current.length === 0 && other.length === 0 && <p className="py-s4 text-center text-sm text-muted">No {horizon} goals yet. Press the plus and type one line.</p>}
      <div className="space-y-2">
        {current.map((n) => <GoalRow key={n.id} node={n} today={today} />)}
      </div>
      {other.length > 0 && (
        <>
          <h2 className="pt-s2 text-sm font-sans font-medium text-muted">Other periods</h2>
          <div className="space-y-2">
            {other.map((n) => <GoalRow key={n.id} node={n} today={today} />)}
          </div>
        </>
      )}
    </main>
  );
}
