"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Plus } from "lucide-react";
import AreaIcon from "./AreaIcon";

/** Life areas in the sidebar. Each one opens Goals filtered to that part of life. */
export default function AreaNav({ areas }: { areas: { id: number; name: string }[] }) {
  const path = usePathname();
  const current = Number(useSearchParams().get("area")) || null;
  return (
    <div className="mt-s3 border-t border-white/10 pt-s3">
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">Life areas</p>
      <ul className="space-y-0.5">
        {areas.map((a) => {
          const active = path === "/goals" && current === a.id;
          return (
            <li key={a.id}>
              <Link href={`/goals?area=${a.id}`} aria-current={active ? "page" : undefined} className={`flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${active ? "bg-white/15 text-white" : "text-white/60 hover:text-white"}`}>
                <AreaIcon name={a.name} />
                <span className="truncate">{a.name}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Link href="/settings#life-areas" className="flex items-center gap-3 rounded-lg px-3 py-1.5 text-sm text-white/40 hover:text-white">
            <Plus size={18} strokeWidth={1.5} /> Add area
          </Link>
        </li>
      </ul>
    </div>
  );
}
