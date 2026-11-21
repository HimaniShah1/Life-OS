"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { mutate } from "@/lib/mutate";

const input = "w-28 rounded-lg border border-border bg-surface px-3 py-2 text-sm";
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Props {
  weekly: number; daily: number; gamification: boolean; streak: boolean; xp: boolean; weekStartDay: number; timezone: string;
}

export default function SettingsForm(p: Props) {
  const router = useRouter();
  const [w, setW] = useState(String(p.weekly));
  const [d, setD] = useState(String(Math.round(p.daily * 100) / 100));
  const [tz, setTz] = useState(p.timezone);
  const [msg, setMsg] = useState("");
  const zones = useMemo(() => {
    try { return (Intl as unknown as { supportedValuesOf(k: string): string[] }).supportedValuesOf("timeZone"); } catch { return []; }
  }, []);

  async function put(key: string, value: string) {
    setMsg("");
    const res = await mutate({ method: "PUT", url: "/api/settings", body: { key, value } });
    if (!res.ok) return setMsg(res.error);
    setMsg(res.queued ? "Saved on this device, will sync" : "Saved");
    router.refresh();
  }
  const toggle = (key: string, on: boolean) => put(key, on ? "on" : "off");
  const row = "flex items-center justify-between gap-3 py-3 text-sm";
  const hint = "block text-xs text-muted";

  return (
    <div className="divide-y divide-border border-y border-border">
      <label className={row}>
        <span>Weekly capacity (hours)<span className={hint}>How many hours you can really give to goals in a week.</span></span>
        <input type="number" min="0.5" step="0.5" className={input} value={w} onChange={(e) => setW(e.target.value)} onBlur={() => Number(w) !== p.weekly && put("weekly_capacity_hours", w)} />
      </label>
      <label className={row}>
        <span>Daily capacity (hours)<span className={hint}>Used for the share of today's time that is planned.</span></span>
        <input type="number" min="0.25" step="0.25" className={input} value={d} onChange={(e) => setD(e.target.value)} onBlur={() => Number(d) !== p.daily && put("daily_capacity_hours", d)} />
      </label>
      <label className={row}>
        <span>Week starts on<span className={hint}>Changes which days make up a week everywhere.</span></span>
        <select className="rounded-lg border border-border bg-surface px-3 py-2 text-sm" defaultValue={p.weekStartDay} onChange={(e) => put("week_start_day", e.target.value)}>
          {DAYS.map((n, i) => <option key={n} value={i}>{n}</option>)}
        </select>
      </label>
      <div className={row}>
        <label htmlFor="tz">Timezone<span className={hint}>Decides what "today" is on every device. Leave empty to follow each device.</span></label>
        <div className="flex items-center gap-2">
          <input id="tz" list="zones" className="w-44 rounded-lg border border-border bg-surface px-3 py-2 text-sm" placeholder="Asia/Kolkata" value={tz} onChange={(e) => setTz(e.target.value)} onBlur={() => tz !== p.timezone && put("timezone", tz)} />
          <datalist id="zones">{zones.map((z) => <option key={z} value={z} />)}</datalist>
          <button type="button" className="text-xs text-muted underline" onClick={() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; setTz(z); put("timezone", z); }}>Use this device</button>
        </div>
      </div>
      <label className={row}>
        <span>Rewards<span className={hint}>Off hides XP, levels and streaks everywhere. Your history is kept.</span></span>
        <input type="checkbox" className="h-5 w-5" defaultChecked={p.gamification} onChange={(e) => toggle("gamification", e.target.checked)} />
      </label>
      <label className={`${row} ${p.gamification ? "" : "opacity-50"}`}>
        <span>Show XP and level</span>
        <input type="checkbox" className="h-5 w-5" disabled={!p.gamification} defaultChecked={p.xp} onChange={(e) => toggle("xp_enabled", e.target.checked)} />
      </label>
      <label className={`${row} ${p.gamification ? "" : "opacity-50"}`}>
        <span>Show streak</span>
        <input type="checkbox" className="h-5 w-5" disabled={!p.gamification} defaultChecked={p.streak} onChange={(e) => toggle("streak_enabled", e.target.checked)} />
      </label>
      <p className="h-6 pt-2 text-xs text-muted" aria-live="polite">{msg}</p>
    </div>
  );
}
