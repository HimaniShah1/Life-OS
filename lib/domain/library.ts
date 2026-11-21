export const LIBRARY_KINDS = ["learn", "watch", "read", "do"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export const ITEM_STATUSES = ["want_to", "in_progress", "completed", "dropped"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];
export const STATUS_LABEL: Record<ItemStatus, string> = { want_to: "Want to", in_progress: "In progress", completed: "Completed", dropped: "Dropped" };

export const VERIFICATION_STATUSES = ["verified", "failed", "pending", "manually_verified"] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];
export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  verified: "Checked", failed: "Link failed", pending: "Not checked yet", manually_verified: "Checked by you",
};

/** An item that counts toward a topic: dropped ones are out of the plan, like dropped tasks. */
export const countsTowardTopic = (i: Pick<LibraryItem, "status">) => i.status !== "dropped";

export interface LibraryItem {
  id: number;
  topicId: number | null;
  kind: LibraryKind;
  title: string;
  /** Empty for a plain checklist entry. With a link it is a resource. */
  link: string;
  domain: string;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  status: ItemStatus;
  position: number;
  createdAt: string;
  completedAt: string | null;
}

export interface Topic {
  id: number;
  kind: LibraryKind;
  title: string;
  roadmapAt?: string | null;
}

export interface Note {
  id: number;
  ownerType: "goal" | "topic" | "item";
  ownerId: number;
  body: string;
}

export const topicProgress = (items: Pick<LibraryItem, "status">[]) => {
  const live = items.filter(countsTowardTopic);
  return { done: live.filter((i) => i.status === "completed").length, total: live.length };
};

export const KIND_INFO: Record<LibraryKind, { title: string; blurb: string }> = {
  learn: { title: "Learn", blurb: "Structured learning, topics and roadmaps" },
  watch: { title: "Watch", blurb: "Videos, talks, courses" },
  read: { title: "Read", blurb: "Books, articles, notes" },
  do: { title: "Do", blurb: "Experiences, places, projects" },
};

/** The image binding key a Library tile reads its picture from. */
export const kindBinding = (k: LibraryKind) => `library:${k}`;
