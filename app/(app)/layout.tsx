import BottomBar from "@/components/BottomBar";
import QuickAddFab from "@/components/QuickAddFab";
import SyncStatus from "@/components/SyncStatus";
import Sidebar from "@/components/Sidebar";
import TimerBar from "@/components/TimerBar";
import TodaySync from "@/components/TodaySync";
import { getToday } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const today = await getToday();
  return (
    <div className="min-h-dvh md:flex">
      <TodaySync serverToday={today} />
      <SyncStatus />
      <Sidebar />
      <div className="min-w-0 flex-1 pb-24 md:pb-s5">{children}</div>
      <TimerBar />
      <QuickAddFab />
      <BottomBar />
    </div>
  );
}
