const letter = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", { weekday: "narrow", timeZone: "UTC" });

/** Seven columns, one a day, filled by the share of that day's tasks and routines that got done. */
export default function WeekDays({ days, today }: { days: { date: string; done: number; total: number }[]; today: string }) {
  return (
    <div>
      <p className="eyebrow">Day by day</p>
      <ol className="mt-2 grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const future = d.date > today;
          const fill = !future && d.total ? Math.round((d.done / d.total) * 100) : 0;
          const text = future ? "not here yet" : d.total ? `${d.done} of ${d.total} done` : "nothing planned";
          return (
            <li key={d.date} className="flex flex-col items-center gap-1" title={text} aria-label={`${d.date}: ${text}`}>
              <span className={`flex h-12 w-full items-end overflow-hidden rounded-md bg-border ${future ? "opacity-50" : ""}`} aria-hidden>
                <span className="w-full bg-text" style={{ height: `${fill}%` }} />
              </span>
              <span className={`text-xs ${d.date === today ? "font-semibold" : "text-muted"}`} aria-hidden>{letter(d.date)}</span>
              <span className="text-[11px] tabular-nums text-muted" aria-hidden>{!future && d.total ? `${d.done}/${d.total}` : "–"}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-xs text-muted">Tasks and routines done each day.</p>
    </div>
  );
}
