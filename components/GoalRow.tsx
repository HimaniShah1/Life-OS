import Link from "next/link";
import { label } from "@/lib/domain/dates";
import { formatMinutes } from "@/lib/domain/format";
import { pace } from "@/lib/domain/progress";
import { nextAction } from "@/lib/domain/tasks";
import type { GoalNode } from "@/lib/domain/types";
import PaceBadge from "./PaceBadge";
import Photo from "./Photo";
import type { AreaLookup } from "@/lib/server/data";
import ProgressBar from "./ProgressBar";

/** A top-level goal reads like a page of the life you want; its children sit under it as plain lines. */
export default function GoalRow({ node, today, areas, depth = 0 }: { node: GoalNode; today: string; areas: AreaLookup; depth?: number }) {
  const p = pace(node, today);
  const pct = Math.round(node.progress * 100);
  const next = depth === 0 ? nextAction(node) : null;
  return (
    <>
      {depth === 0 ? (
        <Link href={`/goals/${node.id}`} className="group flex gap-s2 border-b border-border py-s3 first:pt-s1">
          <Photo id={areas.imageId(node)} label={areas.name(node)} shape="square" className="h-24 w-24 shrink-0 rounded-xl md:h-28 md:w-28" />
          <div className="min-w-0 flex-1">
            <p className="eyebrow">{areas.name(node)}</p>
            <p className="mt-0.5 font-heading text-lg leading-snug md:text-xl">{node.title}</p>
            <div className="mt-2 flex items-center gap-3 text-sm">
              <span className="font-semibold tabular-nums">{pct}%</span>
              <PaceBadge status={p.status} delta={p.delta} />
              <span className="ml-auto hidden text-xs text-muted sm:inline">by {label(node.endDate)}</span>
            </div>
            <ProgressBar value={node.progress} marker={p.expected} className="mt-2" />
            <p className="mt-2 truncate text-xs text-muted">
              {next ? <>Next: <span className="text-text">{next.title}</span>{next.estMinutes > 0 && <> · {formatMinutes(next.estMinutes)}</>}</> : node.children.length ? "All steps done" : "No steps yet. Open it to add the first one."}
            </p>
          </div>
        </Link>
      ) : (
        <Link href={`/goals/${node.id}`} style={{ marginLeft: Math.min(depth, 3) * 16 + 4 }} className="flex items-center gap-3 border-l border-border py-2 pl-s2 text-sm">
          <span className="eyebrow w-12 shrink-0">{node.horizon}</span>
          <span className="min-w-0 flex-1 truncate">{node.title}</span>
          <span className="tabular-nums text-muted">{pct}%</span>
        </Link>
      )}
      {node.children.map((c) => (
        <GoalRow key={c.id} node={c} today={today} areas={areas} depth={depth + 1} />
      ))}
    </>
  );
}
