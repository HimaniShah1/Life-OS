import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AddTopic from "@/components/AddTopic";
import Checklist from "@/components/Checklist";
import NoteSection from "@/components/NoteSection";
import { getDb } from "@/lib/db";
import { listItems, listTopics } from "@/lib/db/library";
import { KIND_INFO, LIBRARY_KINDS, topicProgress, type LibraryKind } from "@/lib/domain/library";
import RoadmapButton from "@/components/RoadmapButton";
import DeleteTopic from "./DeleteTopic";

export default async function LibraryKindPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!LIBRARY_KINDS.includes(kind as LibraryKind)) notFound();
  const k = kind as LibraryKind;
  const db = getDb();
  const [topics, items] = await Promise.all([listTopics(db, k), listItems(db, k)]);
  const loose = items.filter((i) => i.topicId == null);

  return (
    <main className="mx-auto max-w-3xl space-y-s3 p-s2 md:p-s4">
      <Link href="/library" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} strokeWidth={1.5} /> Library</Link>
      <header>
        <h1 className="text-3xl">{KIND_INFO[k].title}</h1>
        <p className="text-sm text-muted">{KIND_INFO[k].blurb}</p>
      </header>
      <AddTopic kind={k} />

      {topics.map((t) => {
        const mine = items.filter((i) => i.topicId === t.id);
        const p = topicProgress(mine);
        return (
          <section key={t.id} className="space-y-s2 rounded-2xl bg-surface p-s2 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xl">{t.title}</h2>
              <span className="text-sm text-muted">{p.done}/{p.total}</span>
            </div>
            <div className="h-1.5 rounded-full bg-border"><div className="h-full rounded-full bg-text" style={{ width: `${p.total ? (p.done / p.total) * 100 : 0}%` }} /></div>
            {k === "learn" && mine.length === 0 && <RoadmapButton topicId={t.id} done={!!t.roadmapAt} />}
            <Checklist key={mine.map((i) => `${i.id}:${i.status}`).join()} items={mine} kind={k} topicId={t.id} />
            <NoteSection owner={{ type: "topic", id: t.id }} label="Topic notes" />
            <DeleteTopic id={t.id} title={t.title} />
          </section>
        );
      })}

      <section className="space-y-s2 rounded-2xl bg-surface p-s2 shadow-sm">
        <h2 className="text-xl">{topics.length ? "Unsorted" : "Items"}</h2>
        <Checklist key={loose.map((i) => `${i.id}:${i.status}`).join()} items={loose} kind={k} topicId={null} />
      </section>
    </main>
  );
}
