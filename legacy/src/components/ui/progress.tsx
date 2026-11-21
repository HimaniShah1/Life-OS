import { cn } from "@/lib/utils";
/** value and marker are 0..1. marker shows where you "should" be (time elapsed). */
export function Progress({ value, marker, className }: { value: number; marker?: number; className?: string }) {
  return (
    <div className={cn("relative h-1.5 w-full rounded-full bg-muted", className)}>
      <div className="h-full rounded-full bg-primary transition-all duration-300" style={{ width: `${Math.round(value * 100)}%` }} />
      {marker !== undefined && (
        <div className="absolute top-[-3px] h-[12px] w-0.5 rounded-full bg-foreground/50" style={{ left: `${Math.round(marker * 100)}%` }} />
      )}
    </div>
  );
}
