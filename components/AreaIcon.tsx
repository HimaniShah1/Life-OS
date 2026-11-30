import { Activity, Briefcase, BookOpen, Code2, Compass, Heart, Home, Layers, ListChecks, Music, Palette, PawPrint, Plane, Rocket, Sparkles, Star, Sprout, Tv, Users, Utensils, type LucideIcon } from "lucide-react";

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
  [/calm|mind|peace|spirit|faith|medit/i, Heart, "#c79cf0"],
  [/home|house|family home|garden|decor/i, Home, "#d9a46f"],
  [/food|cook|eat|nutri|diet|meal/i, Utensils, "#e59b5f"],
  [/music|sing|guitar|piano|band/i, Music, "#e08fb5"],
  [/art|design|creativ|paint|draw|photo|writ/i, Palette, "#e68fd0"],
  [/pet|dog|cat|animal/i, PawPrint, "#c9a27a"],
  [/startup|side|project|launch|build|ship/i, Rocket, "#f09a6b"],
  [/habit|routine|grow|personal|self/i, Sprout, "#7fc98f"],
];

/** Names no rule matches still get a distinct icon and tint, picked from the name so it stays the same between visits. */
const FALLBACKS: [LucideIcon, string][] = [
  [Star, "#e0b85a"], [Compass, "#7aa7f0"], [Sparkles, "#d6a0e8"], [Sprout, "#6fcf97"],
  [Rocket, "#f09a6b"], [Palette, "#e68fd0"], [Heart, "#f07b7b"], [Layers, "#8b9cf0"],
];
const hash = (s: string) => [...s.toLowerCase()].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Icon and tint picked from the area name, so a new area still gets one. */
export function areaLook(name: string): { Icon: LucideIcon; color: string } {
  const hit = RULES.find(([re]) => re.test(name));
  if (hit) return { Icon: hit[1], color: hit[2] };
  const [Icon, color] = FALLBACKS[hash(name) % FALLBACKS.length];
  return { Icon, color };
}

export default function AreaIcon({ name, size = 18 }: { name: string; size?: number }) {
  const { Icon, color } = areaLook(name);
  return <Icon size={size} strokeWidth={1.5} style={{ color }} aria-hidden />;
}
