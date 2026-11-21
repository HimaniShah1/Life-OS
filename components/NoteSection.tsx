import { getDb } from "@/lib/db";
import { getNote } from "@/lib/db/library";
import NoteEditor from "./NoteEditor";

export default async function NoteSection({ owner, label }: { owner: { type: "goal" | "topic" | "item"; id: number }; label?: string }) {
  const note = await getNote(getDb(), owner.type, owner.id);
  return <NoteEditor key={note?.body ?? ""} ownerType={owner.type} ownerId={owner.id} initial={note?.body ?? ""} label={label} />;
}
