export type Horizon = "year" | "month" | "week";
export type Goal = {
  id: number; parent_id: number | null; horizon: Horizon; title: string;
  start_date: string; end_date: string; target: number; current: number; unit: string; est_hours: number;
};
export type Review = { week_start: string; wins: string; blockers: string; next_focus: string } | null;

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { "content-type": "application/json" } });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  return r.json();
}
export const api = {
  goals: () => req<Goal[]>("/api/goals"),
  addGoal: (g: Partial<Goal>) => req<Goal>("/api/goals", { method: "POST", body: JSON.stringify(g) }),
  updateGoal: (id: number, g: Partial<Goal>) => req<Goal>(`/api/goals/${id}`, { method: "PATCH", body: JSON.stringify(g) }),
  deleteGoal: (id: number) => req(`/api/goals/${id}`, { method: "DELETE" }),
  settings: () => req<Record<string, string>>("/api/settings"),
  setSetting: (k: string, value: string) => req(`/api/settings/${k}`, { method: "PUT", body: JSON.stringify({ value }) }),
  review: (week: string) => req<Review>(`/api/reviews/${week}`),
  saveReview: (week: string, r: object) => req(`/api/reviews/${week}`, { method: "PUT", body: JSON.stringify(r) }),
};
