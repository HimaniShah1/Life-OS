/** 4.333 hours becomes "4h 20m"; 0.75 becomes "45m". */
export function formatHours(h: number): string {
  const total = Math.max(0, Math.round(h * 60));
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  if (hh === 0) return `${mm}m`;
  return mm === 0 ? `${hh}h` : `${hh}h ${mm}m`;
}

/** Task durations in the package style: "45 min", "90 min". */
export const formatMinutes = (h: number) => `${Math.round(h * 60)} min`;

export const pctPoints = (x: number) => Math.round(Math.abs(x) * 100);

export function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
