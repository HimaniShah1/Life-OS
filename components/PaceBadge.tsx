import { paceLabel } from "@/lib/domain/progress";
import type { PaceStatus } from "@/lib/domain/types";

const STYLE: Record<PaceStatus, string> = {
  ahead: "bg-ahead/10 text-ahead",
  behind: "bg-behind/10 text-behind",
  "on-track": "bg-info/10 text-info",
  "not-started": "bg-border text-muted",
  ended: "bg-border text-muted",
};
const DOT: Record<PaceStatus, string> = {
  ahead: "bg-ahead",
  behind: "bg-behind",
  "on-track": "bg-info",
  "not-started": "bg-muted",
  ended: "bg-muted",
};

export default function PaceBadge({ status, delta }: { status: PaceStatus; delta: number }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium ${STYLE[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[status]}`} />
      {paceLabel(status, delta)}
    </span>
  );
}
