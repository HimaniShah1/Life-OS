/** 105 minutes becomes "1h 45m"; 45 becomes "45m". */
export function formatDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hh = Math.floor(total / 60);
  const mm = total % 60;
  if (hh === 0) return `${mm}m`;
  return mm === 0 ? `${hh}h` : `${hh}h ${mm}m`;
}

/** Task durations in the package style: "45 min", "90 min". */
export const formatMinutes = (minutes: number) => `${Math.round(minutes)} min`;

export const pctPoints = (x: number) => Math.round(Math.abs(x) * 100);

export function longDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
