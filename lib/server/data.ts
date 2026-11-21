import { cache } from "react";
import { getDb } from "@/lib/db";
import { getBindings, listImages } from "@/lib/db/images";
import { listLifeAreas } from "@/lib/db/lifeareas";
import type { Goal, ImageAsset, LifeArea } from "@/lib/domain/types";

/** One D1 read per request however many goals, tiles or photos a page shows. */
export const getAreas = cache(async (): Promise<LifeArea[]> => listLifeAreas(getDb(), { includeInactive: true }));
export const getAreaMap = cache(async () => new Map((await getAreas()).map((a) => [a.id, a])));
export const getImages = cache(async (): Promise<ImageAsset[]> => listImages(getDb()));
export const getImageMap = cache(async () => new Map((await getImages()).map((i) => [i.id, i])));
export const getImageBindings = cache(async () => getBindings(getDb()));

export interface AreaLookup {
  name: (g: Pick<Goal, "lifeAreaId">) => string;
  imageId: (g: Pick<Goal, "lifeAreaId" | "imageId">) => number | null;
}

/** A goal's own image wins, then its life area's image. Nothing is hardcoded. */
export async function getAreaLookup(): Promise<AreaLookup> {
  const areas = await getAreaMap();
  return {
    name: (g) => (g.lifeAreaId != null ? areas.get(g.lifeAreaId)?.name : undefined) ?? "No life area",
    imageId: (g) => g.imageId ?? (g.lifeAreaId != null ? areas.get(g.lifeAreaId)?.imageId ?? null : null),
  };
}

/** The Home hero: the "hero" binding, else the first life area that has a picture. */
export async function getHeroImageId(): Promise<number | null> {
  const [bindings, imgs, areas] = await Promise.all([getImageBindings(), getImageMap(), getAreas()]);
  const bound = bindings.hero;
  if (bound != null && imgs.get(bound)?.hasFile) return bound;
  return areas.find((a) => a.active && a.imageId != null && imgs.get(a.imageId)?.hasFile)?.imageId ?? null;
}
