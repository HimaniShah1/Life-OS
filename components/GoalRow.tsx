import Link from "next/link";
import { AREA_LABELS, defaultSlotFor } from "@/lib/domain/areas";
import { pace } from "@/lib/domain/progress";
import type { GoalNode } from "@/lib/domain/types";
import PaceBadge from "./PaceBadge";
import PhotoSlot from "./PhotoSlot";

/** One goal with its children indented beneath it. */
export default function GoalRow({ node, today, depth = 0 }: { node: GoalNode; today: string; depth?: number }) {
  const p = pace(node, today);
  const pct = Math.round(node.progress * 100);
  return (
    <>
      <Link
        href={`/goals/${node.id}`}
        style={{ marginLeft: Math.min(depth, 3) * 16 }}
        className="flex items-center gap-3 rounded-xl bg-surface p-2 shadow-sm"
      >
        <PhotoSlot slot={defaultSlotFor(node.area)} className="h-14 w-14 shrink-0 rounded-lg" />
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted">{AREA_LABELS[node.area] ?? node.area}</p>
          <p className="truncate text-sm font-medium">{node.title}</p>
          <PaceBadge status={p.status} delta={p.delta} />
        </div>
        <span className="pr-2 text-lg font-semibold tabular-nums">{pct}%</span>
      </Link>
      {node.children.map((c) => (
        <GoalRow key={c.id} node={c} today={today} depth={depth + 1} />
      ))}
    </>
  );
}
