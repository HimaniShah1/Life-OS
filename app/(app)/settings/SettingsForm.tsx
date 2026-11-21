"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mutate } from "@/lib/mutate";

const input = "w-28 rounded-lg border border-border bg-surface px-3 py-2 text-sm";

export default function SettingsForm({ weekly, daily, gamification }: { weekly: number; daily: number; gamification: boolean }) {
  const router = useRouter();
  const [w, setW] = useState(String(weekly));
  const [d, setD] = useState(String(Math.round(daily * 100) / 100));
  const [g, setG] = useState(gamification);
  const [msg, setMsg] = useState("");

  async function put(key: string, value: string) {
    setMsg("");
    const res = await mutate({ method: "PUT", url: "/api/settings", body: { key, value } });
    if (!res.ok) return setMsg(res.error);
    setMsg("Saved");
    router.refresh();
  }

  return (
    <div className="space-y-s2 rounded-2xl bg-surface p-s2 shadow-sm">
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>Weekly capacity (hours)<span className="block text-xs text-muted">How many hours you can really give to goals in a week.</span></span>
        <input type="number" min="0.5" step="0.5" className={input} value={w} onChange={(e) => setW(e.target.value)} onBlur={() => Number(w) !== weekly && put("weekly_capacity_hours", w)} />
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>Daily capacity (hours)<span className="block text-xs text-muted">Used for "share of today's time used".</span></span>
        <input type="number" min="0.25" step="0.25" className={input} value={d} onChange={(e) => setD(e.target.value)} onBlur={() => Number(d) !== daily && put("daily_capacity_hours", d)} />
      </label>
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>Streak, level and XP<span className="block text-xs text-muted">Switch off to hide every badge.</span></span>
        <input
          type="checkbox"
          className="h-5 w-5"
          checked={g}
          onChange={(e) => { setG(e.target.checked); put("gamification", e.target.checked ? "on" : "off"); }}
        />
      </label>
      <p className="h-4 text-xs text-muted" aria-live="polite">{msg}</p>
    </div>
  );
}
