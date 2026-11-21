import PhotoSlot from "@/components/PhotoSlot";
import { getSlots } from "@/lib/photos/server";
import AddSlot from "./AddSlot";

export default async function PhotoGrid() {
  const slots = await getSlots();
  return (
    <div className="space-y-s2">
      <div className="grid grid-cols-2 gap-s2 md:grid-cols-3 lg:grid-cols-4">
        {slots.map((s) => (
          <figure key={s.slot} className="space-y-1">
            <PhotoSlot slot={s.slot} editable className="aspect-[4/3] rounded-xl" />
            <figcaption className="text-xs text-muted">{s.label}{s.isCustom ? " (custom)" : ""}</figcaption>
          </figure>
        ))}
      </div>
      <AddSlot />
    </div>
  );
}
