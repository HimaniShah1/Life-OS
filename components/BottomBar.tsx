import NavLink from "./NavLink";

export default function BottomBar() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      <NavLink variant="bar" href="/" icon="home" label="Home" />
      <NavLink variant="bar" href="/goals" icon="goals" label="Goals" />
      <NavLink variant="bar" href="/library" icon="library" label="Library" />
      <NavLink variant="bar" href="/progress" icon="progress" label="Progress" />
    </nav>
  );
}
