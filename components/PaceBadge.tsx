import { paceLabel } from "@/lib/domain/progress";
import type { PaceStatus } from "@/lib/domain/types";

const TEXT: Record<PaceStatus, string> = {
  ahead: "text-ahead",
  behind: "text-behind",
  "on-track": "text-info",
  "not-started": "text-muted",
  completed: "text-ahead",
  overdue: "text-behind",
};
const DOT: Record<PaceStatus, string> = {
  ahead: "bg-ahead",
  behind: "bg-behind",
  "on-track": "bg-info",
  "not-started": "bg-muted",
  completed: "bg-ahead",
  overdue: "bg-behind",
};

/** Status as a dot and a few words. No pill: the colour is the only decoration. */
export default function PaceBadge({ status, delta }: { status: PaceStatus; delta: number }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium ${TEXT[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${DOT[status]}`} />
      {paceLabel(status, delta)}
    </span>
  );
}
