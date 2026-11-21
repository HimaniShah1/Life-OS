import { SLOT_LABELS, type SlotKey } from "@/lib/domain/areas";
import { getSlotMap } from "@/lib/photos/server";
import ChangePhoto from "./ChangePhoto";

/** A picture that points at a slot, never a file. An empty slot is a flat tile with its name. */
export default async function PhotoSlot({
  slot,
  className = "",
  editable = false,
}: {
  slot: SlotKey;
  className?: string;
  editable?: boolean;
}) {
  const info = (await getSlotMap()).get(slot);
  const label = info?.label ?? SLOT_LABELS[slot] ?? slot;
  return (
    <div className={`relative overflow-hidden bg-border ${className}`}>
      {info?.hasPhoto ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/api/photos/${slot}?v=${encodeURIComponent(info.updatedAt ?? "")}`}
          alt={label}
          loading="lazy"
          className="h-full w-full object-cover object-[center_30%]"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-2 text-center text-xs font-medium text-muted">
          {label}
        </div>
      )}
      {editable && <ChangePhoto slot={slot} label={label} />}
    </div>
  );
}
