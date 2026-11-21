import { getDb } from "@/lib/db";
import { getSettings } from "@/lib/db/settings";
import PhotoGrid from "./PhotoGrid";
import SettingsForm from "./SettingsForm";

export default async function SettingsPage() {
  const s = await getSettings(getDb());
  return (
    <main className="mx-auto max-w-3xl space-y-s3 p-s2 md:p-s4">
      <h1 className="text-3xl">Settings</h1>
      <section className="space-y-2">
        <h2 className="text-xl">Time and rewards</h2>
        <SettingsForm weekly={s.weeklyCapacityHours} daily={s.dailyCapacityHours} gamification={s.gamification} />
      </section>
      <section className="space-y-2">
        <h2 className="text-xl">Photos</h2>
        <p className="text-sm text-muted">Every picture in the app points at one of these slots. Tap Change photo to replace one. Photos stay private to you.</p>
        <PhotoGrid />
      </section>
    </main>
  );
}
