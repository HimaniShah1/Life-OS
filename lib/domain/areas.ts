export const AREAS = [
  "career", "coding", "health", "life", "relationships",
  "finance", "learn", "watch", "read", "do",
] as const;
export type AreaKey = (typeof AREAS)[number];

export const SLOTS = [
  "career", "coding", "speaking", "study", "fitness", "tennis", "travel", "explore",
  "friends", "family", "relationship", "home", "calm", "financial-freedom", "vision",
  "watch", "read", "do",
] as const;
/** Built-in slots plus any custom slot the user adds. */
export type SlotKey = (typeof SLOTS)[number] | (string & {});

const AREA_SLOT: Record<AreaKey, SlotKey> = {
  career: "career",
  coding: "coding",
  health: "fitness",
  life: "travel",
  relationships: "relationship",
  finance: "financial-freedom",
  learn: "study",
  watch: "watch",
  read: "read",
  do: "do",
};

export const defaultSlotFor = (area: AreaKey): SlotKey => AREA_SLOT[area];

export const SLOT_LABELS: Record<string, string> = {
  career: "Career",
  coding: "Coding",
  speaking: "Speaking",
  study: "Study",
  fitness: "Fitness",
  tennis: "Tennis",
  travel: "Travel",
  explore: "Explore",
  friends: "Friends",
  family: "Family",
  relationship: "Relationship",
  home: "Home",
  calm: "Calm",
  "financial-freedom": "Financial Freedom",
  vision: "Vision",
  watch: "Watch",
  read: "Read",
  do: "Do",
};

export const AREA_LABELS: Record<AreaKey, string> = {
  career: "Career",
  coding: "Coding",
  health: "Health",
  life: "Life",
  relationships: "Relationships",
  finance: "Finance",
  learn: "Learn",
  watch: "Watch",
  read: "Read",
  do: "Do",
};

const HERO_ORDER = ["vision", "career", "home"] as const;

/** The slot Home shows full bleed: Vision, else Career, else Home, else none. */
export function heroSlot(present: readonly SlotKey[]): SlotKey | null {
  return HERO_ORDER.find((s) => present.includes(s)) ?? null;
}
