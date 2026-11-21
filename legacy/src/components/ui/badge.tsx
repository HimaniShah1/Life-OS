import { cn } from "@/lib/utils";
const tone = {
  ahead: "bg-ahead/15 text-ahead",
  "on-track": "bg-on-track/15 text-on-track",
  behind: "bg-behind/15 text-behind",
  "not-started": "bg-muted text-muted-foreground",
  ended: "bg-muted text-muted-foreground",
  neutral: "bg-muted text-foreground",
  danger: "bg-destructive/15 text-destructive",
};
export function Badge({ tone: t = "neutral", children }: { tone?: keyof typeof tone; children: React.ReactNode }) {
  return <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", tone[t])}>{children}</span>;
}
