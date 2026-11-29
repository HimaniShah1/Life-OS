import Link from "next/link";
import { label } from "@/lib/domain/dates";
import { isDone } from "@/lib/domain/tasks";
import type { GoalNode } from "@/lib/domain/types";
import TaskList from "./TaskList";

const dot = "absolute -left-[5.5px] top-[8px] h-2.5 w-2.5 rounded-full border-2 border-text";
const li = "relative border-l border-border pl-5";

/** One continuous path: the goals above, this goal, then everything beneath it down to the day. */
export default function PathTree({ chain, current, isRoot = true }: { chain: GoalNode[]; current: GoalNode; isRoot?: boolean }) {
  if (chain.length === 0) return <ol className="ml-[6px]"><Here node={current} /></ol>;
  const [head, ...rest] = chain;
  return (
    <ol className={isRoot ? "ml-[6px]" : ""}>
      <li className={li}>
        <span className={`${dot} bg-bg`} />
        <Link href={`/goals/${head.id}`} className="block py-1.5">
          <span className="eyebrow">{head.horizon}</span>
          <span className="flex items-baseline gap-3"><span className="min-w-0 flex-1 truncate text-sm text-muted">{head.title}</span><span className="text-xs tabular-nums text-muted">{Math.round(head.progress * 100)}%</span></span>
        </Link>
        <PathTree chain={rest} current={current} isRoot={false} />
      </li>
    </ol>
  );
}

function Here({ node }: { node: GoalNode }) {
  return (
    <li className={li}>
      <span className={`${dot} bg-text`} />
      <div className="py-1.5">
        <span className="eyebrow text-text">{node.horizon} · you are here</span>
        <p className="font-heading text-lg leading-snug">{node.title}</p>
      </div>
      {shown(node).length > 0 && (
        <ul>
          {shown(node).map((c) => <Below key={c.id} node={c} />)}
        </ul>
      )}
    </li>
  );
}

function Below({ node }: { node: GoalNode }) {
  const leaf = node.children.length === 0;
  return (
    <li className={li}>
      <span className={`${dot} ${isDone(node) || node.progress >= 1 ? "bg-text" : "bg-bg"} opacity-70`} />
      {leaf ? (
        <div>
          <span className="eyebrow mt-1 block">{node.horizon} · {label(node.startDate)}</span>
          <TaskList tasks={[{ id: node.id, title: node.title, estMinutes: node.estMinutes, target: node.target, done: isDone(node) }]} />
        </div>
      ) : (
        <>
          <Link href={`/goals/${node.id}`} className="block py-1.5">
            <span className="eyebrow">{node.horizon} · {label(node.startDate)} to {label(node.endDate)}</span>
            <span className="flex items-baseline gap-3"><span className="min-w-0 flex-1 truncate text-[15px] font-medium">{node.title}</span><span className="text-xs tabular-nums text-muted">{Math.round(node.progress * 100)}%</span></span>
          </Link>
          <ul>
            {shown(node).map((c) => <Below key={c.id} node={c} />)}
          </ul>
        </>
      )}
    </li>
  );
}

/** Habit instances live in Today. The path shows milestones, unless a goal has only habits. */
function shown(n: GoalNode): GoalNode[] {
  const real = n.children.filter((c) => c.recurrenceId == null);
  return real.length > 0 ? real : n.children;
}
