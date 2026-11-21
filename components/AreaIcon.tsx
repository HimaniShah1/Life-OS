import { Activity, Briefcase, BookOpen, Circle, Code2, Heart, Layers, ListChecks, Plane, Sparkles, Tv, Users, type LucideIcon } from "lucide-react";

const RULES: [RegExp, LucideIcon, string][] = [
  [/career|work|job|business/i, Briefcase, "#8b9cf0"],
  [/health|fit|body|sport/i, Activity, "#f07b7b"],
  [/financ|money|wealth/i, Layers, "#f0b35a"],
  [/learn|study|skill|read/i, BookOpen, "#6fcf97"],
  [/cod|dev|engineer|program/i, Code2, "#7fd6d6"],
  [/watch|movie|show|tv/i, Tv, "#d6a0e8"],
  [/^do$|todo|task|chore/i, ListChecks, "#e0c36a"],
  [/^life$|general|misc/i, Sparkles, "#e8d28a"],
  [/travel|adventure|explor/i, Plane, "#7aa7f0"],
  [/relat|family|friend|love|people/i, Users, "#f09a7b"],
  [/calm|mind|peace|spirit/i, Heart, "#c79cf0"],
];

/** Icon and tint picked from the area name, so a new area still gets one. */
export function areaLook(name: string): { Icon: LucideIcon; color: string } {
  const hit = RULES.find(([re]) => re.test(name));
  return hit ? { Icon: hit[1], color: hit[2] } : { Icon: Circle, color: "#b8b0a6" };
}

export default function AreaIcon({ name, size = 18 }: { name: string; size?: number }) {
  const { Icon, color } = areaLook(name);
  return <Icon size={size} strokeWidth={1.5} style={{ color }} aria-hidden />;
}
