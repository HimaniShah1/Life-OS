import Link from "next/link";
import type { Horizon } from "@/lib/domain/types";

const TABS: Horizon[] = ["year", "month", "week", "day"];

/** Year to day as a path: the active step is underlined, the others are quiet. */
export default function HorizonTabs({ active, area }: { active: Horizon; area?: number | null }) {
  return (
    <div role="tablist" aria-label="Goal horizon" className="flex gap-s3 border-b border-border text-sm">
      {TABS.map((h) => (
        <Link key={h} href={`/goals?h=${h}${area ? `&area=${area}` : ""}`} role="tab" aria-selected={active === h} className={`-mb-px border-b-2 pb-3 capitalize ${active === h ? "border-text font-medium text-text" : "border-transparent text-muted"}`}>
          {h}
        </Link>
      ))}
    </div>
  );
}
