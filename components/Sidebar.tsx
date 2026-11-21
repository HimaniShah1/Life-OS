import { Suspense } from "react";
import { getAreas } from "@/lib/server/data";
import AreaNav from "./AreaNav";
import NavLink from "./NavLink";

export default async function Sidebar() {
  const areas = (await getAreas()).filter((a) => a.active);
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col bg-[#1a1613] p-s3 md:flex">
      <p className="mb-s4 font-heading text-xl italic text-white">My Life OS</p>
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        <NavLink variant="side" href="/" icon="home" label="Home" />
        <NavLink variant="side" href="/goals" icon="goals" label="Goals" />
        <NavLink variant="side" href="/library" icon="library" label="Library" />
        <NavLink variant="side" href="/review" icon="review" label="Review" />
        <NavLink variant="side" href="/progress" icon="progress" label="Progress" />
        <NavLink variant="side" href="/history" icon="history" label="History" />
        <Suspense><AreaNav areas={areas.map((a) => ({ id: a.id, name: a.name }))} /></Suspense>
        <div className="mt-auto pt-s3">
          <NavLink variant="side" href="/settings" icon="settings" label="Settings" />
        </div>
      </nav>
    </aside>
  );
}
