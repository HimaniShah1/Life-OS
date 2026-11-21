export const LIBRARY_KINDS = ["learn", "watch", "read", "do"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

export interface LibraryItem {
  id: number;
  topicId: number | null;
  kind: LibraryKind;
  title: string;
  link: string;
  linkStatus: "none" | "verified" | "unverified";
  status: "todo" | "done";
  position: number;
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

export const topicProgress = (items: Pick<LibraryItem, "status">[]) => ({
  done: items.filter((i) => i.status === "done").length,
  total: items.length,
});

export const KIND_INFO: Record<LibraryKind, { title: string; blurb: string }> = {
  learn: { title: "Learn", blurb: "Structured learning, topics and roadmaps" },
  watch: { title: "Watch", blurb: "Videos, talks, courses" },
  read: { title: "Read", blurb: "Books, articles, notes" },
  do: { title: "Do", blurb: "Experiences, places, projects" },
};

/** The image binding key a Library tile reads its picture from. */
export const kindBinding = (k: LibraryKind) => `library:${k}`;
