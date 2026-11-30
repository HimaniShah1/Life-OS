import Photo from "@/components/Photo";
import { getDb } from "@/lib/db";
import { imageUsage } from "@/lib/db/images";
import { getSettings } from "@/lib/db/settings";
import { KIND_INFO, LIBRARY_KINDS, kindBinding } from "@/lib/domain/library";
import { getAreas, getImageBindings, getImages } from "@/lib/server/data";
import MantraForm from "./MantraForm";
import QuotesForm from "./QuotesForm";
import LifeAreasEditor from "./LifeAreasEditor";
import { AddImage, BindingPicker, ImageActions } from "./ImageLibrary";
import SettingsForm from "./SettingsForm";

export default async function SettingsPage() {
  const db = getDb();
  const [s, areas, images, bindings] = await Promise.all([getSettings(db), getAreas(), getImages(), getImageBindings()]);
  const usage = await Promise.all(images.map(async (i) => ({ id: i.id, u: await imageUsage(db, i.id) })));
  const uses = new Map(usage.map((x) => [x.id, x.u.goals + x.u.areas + x.u.bindings]));
  const choices = images.filter((i) => i.hasFile).map((i) => ({ id: i.id, name: i.name }));
  const thumbs = Object.fromEntries(areas.map((a) => [a.id, <Photo key={a.id} id={a.imageId} label={a.name} change={{ kind: "area", id: a.id }} aspect="square" shape="square" compact className="h-12 w-12 rounded-lg" />]));

  return (
    <main className="mx-auto max-w-3xl space-y-s4 p-s2 md:p-s4">
      <header>
        <p className="eyebrow">Everything here changes the app, with no code change</p>
        <h1 className="text-4xl">Settings</h1>
      </header>

      <section className="space-y-2">
        <h2 className="text-2xl">Your mantra</h2>
        <p className="text-sm text-muted">The line over the picture on Home. Leave it empty and save to go back to the default.</p>
        <MantraForm mantra={s.mantra} />
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl">Quotes that keep you moving</h2>
        <p className="text-sm text-muted">One per line. Home shows one a day beside the quick actions. Save it empty to go back to the defaults.</p>
        <QuotesForm quotes={s.quotes} />
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl">Time, week and rewards</h2>
        <SettingsForm weekly={s.weeklyCapacityHours} daily={s.dailyCapacityHours} gamification={s.gamification} streak={s.streakEnabled} xp={s.xpEnabled} weekStartDay={s.weekStartDay} timezone={s.timezone} />
      </section>

      <section id="life-areas" className="space-y-2">
        <h2 className="text-2xl">Life areas</h2>
        <p className="text-sm text-muted">The parts of your life your goals belong to. Tap a picture to replace it.</p>
        <LifeAreasEditor areas={areas} thumbs={thumbs} />
      </section>

      <section className="space-y-2">
        <h2 className="text-2xl">Pictures</h2>
        <p className="text-sm text-muted">Replacing a picture changes it everywhere it is used. They stay private to you.</p>
        <div className="divide-y divide-border border-y border-border">
          <BindingPicker bindingKey="hero" label="Home hero" value={bindings.hero ?? null} images={choices} />
          {LIBRARY_KINDS.map((k) => (
            <BindingPicker key={k} bindingKey={kindBinding(k)} label={`Library: ${KIND_INFO[k].title}`} value={bindings[kindBinding(k)] ?? null} images={choices} />
          ))}
        </div>
        <AddImage />
        <div className="grid grid-cols-2 gap-s2 pt-s1 md:grid-cols-3">
          {images.map((i) => (
            <figure key={i.id} className="space-y-1.5">
              <Photo id={i.id} label={i.name} change={{ kind: "none" }} aspect={i.aspect} shape="landscape" className="aspect-[4/3] rounded-xl" />
              <ImageActions id={i.id} name={i.name} inUse={uses.get(i.id) ?? 0} />
            </figure>
          ))}
        </div>
      </section>
    </main>
  );
}
