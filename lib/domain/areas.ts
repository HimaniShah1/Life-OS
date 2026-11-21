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
