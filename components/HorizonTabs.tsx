import Link from "next/link";
import type { Horizon } from "@/lib/domain/types";

const TABS: Horizon[] = ["year", "month", "week", "day"];

export default function HorizonTabs({ active }: { active: Horizon }) {
  return (
    <div role="tablist" aria-label="Goal horizon" className="grid grid-cols-4 gap-1 rounded-lg bg-border p-1 text-sm">
      {TABS.map((h) => (
        <Link key={h} href={`/goals?h=${h}`} role="tab" aria-selected={active === h} className={`rounded-md py-2 text-center capitalize ${active === h ? "bg-surface font-medium shadow-sm" : "text-muted"}`}>
          {h}
        </Link>
      ))}
    </div>
  );
}
