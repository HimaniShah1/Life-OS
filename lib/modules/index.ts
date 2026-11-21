import { career } from "./career";
import { fitness } from "./fitness";
import { generic } from "./generic";
import { learning } from "./learning";
import { lifeSkills } from "./lifeSkills";
import { social } from "./social";
import type { DomainModule } from "./types";

/** Modules that can plan today. Travel and relationships are not here: they have no plan to generate yet. */
export const MODULES: DomainModule[] = [career, social, learning, fitness, lifeSkills, generic];

export const getModule = (key: string): DomainModule => MODULES.find((m) => m.key === key) ?? generic;

/** The module a life area belongs to by name. Falls back to the general plan. */
export function moduleForArea(areaName: string | undefined): DomainModule {
  if (!areaName) return generic;
  return MODULES.find((m) => m.matchesArea(areaName)) ?? generic;
}

export type { DomainModule } from "./types";
