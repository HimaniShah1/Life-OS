// A running task timer lives in localStorage so a refresh or a closed tab does not lose it.
const KEY = "life-os-timer";
export interface RunningTimer {
  goalId: number;
  title: string;
  startedAt: number;
  baseMinutes: number;
  /** The goal's target, so "Done" can complete it. */
  target: number;
}

const read = (): RunningTimer | null => {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "null");
    return v && typeof v.goalId === "number" && typeof v.startedAt === "number" ? v : null;
  } catch {
    return null;
  }
};
const emit = () => window.dispatchEvent(new Event("life-os-timer"));

export const getTimer = read;
export function startTimer(t: Omit<RunningTimer, "startedAt">) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...t, startedAt: Date.now() }));
  } catch {}
  emit();
}
/** Clears the timer and returns the minutes worked in total on that goal, or null if none was running. */
export function stopTimer(): { goalId: number; actualMinutes: number } | null {
  const t = read();
  if (!t) return null;
  try {
    localStorage.removeItem(KEY);
  } catch {}
  emit();
  return { goalId: t.goalId, actualMinutes: Math.round(t.baseMinutes + (Date.now() - t.startedAt) / 60_000) };
}
export const subscribeTimer = (fn: () => void) => {
  window.addEventListener("life-os-timer", fn);
  window.addEventListener("storage", fn);
  return () => {
    window.removeEventListener("life-os-timer", fn);
    window.removeEventListener("storage", fn);
  };
};
