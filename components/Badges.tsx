import { Flame, Layers, Star } from "lucide-react";
import { visibleBadges } from "@/lib/domain/gamify";

const pill = "flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium";

/** Streak, level and XP. Renders nothing at all when the setting is off. */
export default function Badges({ enabled, streak, level, xp }: { enabled: boolean; streak: number; level: number; xp: number }) {
  const b = visibleBadges(enabled, { streak, level, xp });
  if (!b) return null;
  return (
    <div className="flex flex-wrap gap-2">
      <span className={pill}><Flame size={16} strokeWidth={1.5} className="text-[#ea580c]" />{b.streak} Day Streak</span>
      <span className={pill}><Layers size={16} strokeWidth={1.5} />Level {b.level}</span>
      <span className={pill}><Star size={16} strokeWidth={1.5} className="text-[#ca8a04]" />{b.xp.toLocaleString("en-US")} XP</span>
    </div>
  );
}
