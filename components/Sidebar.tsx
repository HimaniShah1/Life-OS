import NavLink from "./NavLink";

export default function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col bg-[#1a1613] p-s3 md:flex">
      <p className="mb-s4 font-heading text-xl italic text-white">My Life OS</p>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-1">
        <NavLink variant="side" href="/" icon="home" label="Home" />
        <NavLink variant="side" href="/goals" icon="goals" label="Goals" />
        <NavLink variant="side" href="/library" icon="library" label="Library" />
        <NavLink variant="side" href="/review" icon="review" label="Review" />
        <NavLink variant="side" href="/progress" icon="progress" label="Progress" />
        <NavLink variant="side" href="/history" icon="history" label="History" />
        <div className="mt-auto">
          <NavLink variant="side" href="/settings" icon="settings" label="Settings" />
        </div>
      </nav>
    </aside>
  );
}
