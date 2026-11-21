/** A slim bar. `marker` is how much of the period has passed, drawn as a tick. */
export default function ProgressBar({ value, marker, className = "" }: { value: number; marker?: number; className?: string }) {
  const w = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className={`relative h-1 rounded-full bg-border ${className}`}>
      <div className="h-full rounded-full bg-text" style={{ width: `${w}%` }} />
      {marker != null && <div className="absolute -top-1 h-3 w-px bg-muted" style={{ left: `${Math.round(Math.max(0, Math.min(1, marker)) * 100)}%` }} aria-hidden />}
    </div>
  );
}
