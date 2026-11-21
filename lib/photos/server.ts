import { cache } from "react";
import { getDb } from "@/lib/db";
import { listSlots, type SlotInfo } from "@/lib/db/photos";
import { heroSlot } from "@/lib/domain/areas";

/** One D1 read per request, however many photos a page shows. */
export const getSlots = cache(async (): Promise<SlotInfo[]> => listSlots(getDb()));

export const getSlotMap = cache(async () => new Map((await getSlots()).map((s) => [s.slot, s])));

export async function getHeroSlot() {
  const present = (await getSlots()).filter((s) => s.hasPhoto).map((s) => s.slot);
  return heroSlot(present);
}
