import BottomBar from "@/components/BottomBar";
import { DialogProvider } from "@/components/ConfirmDialog";
import QuickAddFab from "@/components/QuickAddFab";
import SyncStatus from "@/components/SyncStatus";
import Sidebar from "@/components/Sidebar";
import TimerBar from "@/components/TimerBar";
import TodaySync from "@/components/TodaySync";
import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import { getAreas } from "@/lib/server/data";
import { getToday } from "@/lib/today";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const today = await getToday();
  const { timezone } = await getSettings(getDb());
  return (
    <DialogProvider>
    <div className="min-h-dvh md:flex">
      <TodaySync serverToday={today} timezone={timezone} />
      <SyncStatus />
      <Sidebar />
      <div className="min-w-0 flex-1 pb-24 md:pb-s5">{children}</div>
      <TimerBar />
      <QuickAddFab areas={(await getAreas()).filter((a) => a.active)} />
      <BottomBar />
    </div>
    </DialogProvider>
  );
}
