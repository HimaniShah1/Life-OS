"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, BookOpen, ClipboardList, History, House, Settings, Target } from "lucide-react";

const ICONS = { home: House, goals: Target, library: BookOpen, progress: BarChart3, review: ClipboardList, settings: Settings, history: History };
export type NavIcon = keyof typeof ICONS;

export default function NavLink({ href, icon, label, variant }: { href: string; icon: NavIcon; label: string; variant: "bar" | "side" }) {
  const path = usePathname();
  const active = href === "/" ? path === "/" : path.startsWith(href);
  const Icon = ICONS[icon];
  if (variant === "bar") {
    return (
      <Link href={href} aria-current={active ? "page" : undefined} className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] ${active ? "text-text" : "text-muted"}`}>
        <Icon size={22} strokeWidth={active ? 2 : 1.5} />
        {label}
      </Link>
    );
  }
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? "bg-white/15 text-white" : "text-white/60 hover:text-white"}`}>
      <Icon size={18} strokeWidth={1.5} />
      {label}
    </Link>
  );
}
