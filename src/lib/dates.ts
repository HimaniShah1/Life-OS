// All dates are local YYYY-MM-DD strings. Weeks start Monday.
export const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (s: string, n: number) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return fmt(d);
};
export const weekStart = (s: string) => {
  const d = parse(s);
  const dow = (d.getDay() + 6) % 7; // Mon=0
  d.setDate(d.getDate() - dow);
  return fmt(d);
};
export const weekEnd = (s: string) => addDays(weekStart(s), 6);
export const monthRange = (s: string) => {
  const d = parse(s);
  return { start: fmt(new Date(d.getFullYear(), d.getMonth(), 1)), end: fmt(new Date(d.getFullYear(), d.getMonth() + 1, 0)) };
};
export const yearRange = (s: string) => {
  const y = parse(s).getFullYear();
  return { start: `${y}-01-01`, end: `${y}-12-31` };
};
export const today = () => fmt(new Date());
export const label = (s: string) => parse(s).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
export const daysBetween = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
