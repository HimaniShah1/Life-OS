import Link from "next/link";
import NewGoalButton from "@/components/NewGoalButton";
import GoalRow from "@/components/GoalRow";
import HorizonTabs from "@/components/HorizonTabs";
import { getDb } from "@/lib/db";
import { listGoals } from "@/lib/db/goals";
import { buildTree } from "@/lib/domain/progress";
import type { GoalNode, Horizon } from "@/lib/domain/types";
import { getAreaLookup, getAreas } from "@/lib/server/data";
import { getToday } from "@/lib/today";

const HORIZONS: Horizon[] = ["year", "month", "week", "day"];
const flatten = (nodes: GoalNode[]): GoalNode[] => nodes.flatMap((n) => [n, ...flatten(n.children)]);

export default async function GoalsPage({ searchParams }: { searchParams: Promise<{ h?: string; area?: string }> }) {
  const { h, area } = await searchParams;
  const areaId = Number(area) || null;
  const horizon: Horizon = HORIZONS.includes(h as Horizon) ? (h as Horizon) : "year";
  const today = await getToday();
  const areas = await getAreaLookup();
  const nodes = flatten(buildTree(await listGoals(getDb()))).filter((n) => n.horizon === horizon && (areaId == null || n.lifeAreaId === areaId));
  // Only list a goal at the top if its parent is not already on this tab.
  const ids = new Set(nodes.map((n) => n.id));
  const tops = nodes.filter((n) => n.parentId == null || !ids.has(n.parentId));
  const current = tops.filter((n) => n.startDate <= today && n.endDate >= today);
  const other = tops.filter((n) => !current.includes(n)).sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <main className="mx-auto max-w-3xl p-s2 md:p-s4">
      <header className="flex items-end justify-between pb-s3">
        <div>
          <p className="eyebrow">The life I am building</p>
          <h1 className="text-4xl">{areaId ? (await getAreas()).find((a) => a.id === areaId)?.name ?? "Goals" : "Goals"}</h1>
        </div>
        <div className="flex items-center gap-s3">
          <Link href="/review" className="hidden text-sm text-muted underline-offset-4 hover:underline sm:inline">Weekly review</Link>
          <NewGoalButton horizon={horizon} areas={(await getAreas()).filter((a) => a.active)} />
        </div>
      </header>
      <HorizonTabs active={horizon} area={areaId} />
      {current.length === 0 && other.length === 0 && <p className="py-s4 text-center text-sm text-muted">No {horizon} goals yet. Press New goal and name what you are building.</p>}
      <div className="pt-s2">
        {current.map((n) => <GoalRow key={n.id} node={n} today={today} areas={areas} />)}
      </div>
      {other.length > 0 && (
        <>
          <p className="eyebrow pt-s3">Other periods</p>
          <div className="pt-s1">
            {other.map((n) => <GoalRow key={n.id} node={n} today={today} areas={areas} />)}
          </div>
        </>
      )}
    </main>
  );
}
