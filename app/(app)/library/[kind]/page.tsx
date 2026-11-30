import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AddTopic from "@/components/AddTopic";
import Checklist from "@/components/Checklist";
import NoteSection from "@/components/NoteSection";
import { getDb } from "@/lib/db";
import { listItems, listTopics } from "@/lib/db/library";
import { KIND_INFO, LIBRARY_KINDS, kindBinding, topicProgress, type LibraryKind } from "@/lib/domain/library";
import { getImageBindings } from "@/lib/server/data";
import Photo from "@/components/Photo";
import ProgressBar from "@/components/ProgressBar";
import RoadmapButton from "@/components/RoadmapButton";
import DeleteTopic from "./DeleteTopic";

export default async function LibraryKindPage({ params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!LIBRARY_KINDS.includes(kind as LibraryKind)) notFound();
  const k = kind as LibraryKind;
  const db = getDb();
  const [topics, items] = await Promise.all([listTopics(db, k), listItems(db, k)]);
  const loose = items.filter((i) => i.topicId == null);
  const keyOf = (xs: typeof items) => xs.map((i) => `${i.id}:${i.status}:${i.verificationStatus}`).join();
  const bound = (await getImageBindings())[kindBinding(k)] ?? null;

  return (
    <main className="mx-auto max-w-3xl space-y-s4 p-s2 md:p-s4">
      <Link href="/library" className="inline-flex items-center gap-1 text-sm text-muted"><ArrowLeft size={16} strokeWidth={1.5} /> Library</Link>
      <header className="relative isolate flex h-36 flex-col justify-end overflow-hidden rounded-2xl p-s3 text-white">
        <div className="absolute inset-0 -z-10"><Photo id={bound} label={KIND_INFO[k].title} change={{ kind: "binding", key: kindBinding(k) }} aspect="landscape" shape="landscape" className="h-full w-full" /></div>
        <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/75 to-black/10" />
        <div className="max-w-[60%]">
          <h1 className="text-4xl">{KIND_INFO[k].title}</h1>
          <p className="text-sm text-white/85">{KIND_INFO[k].blurb}</p>
        </div>
      </header>
      <AddTopic kind={k} />

      {topics.map((t) => {
        const mine = items.filter((i) => i.topicId === t.id);
        const steps = mine.filter((i) => !i.link);
        const links = mine.filter((i) => i.link);
        const p = topicProgress(mine);
        return (
          <section key={t.id} className="space-y-s2 border-t border-border pt-s3">
            <div>
              <p className="eyebrow">{p.total ? `${p.done} / ${p.total} completed` : "No items yet"}</p>
              <h2 className="mt-1 text-3xl">{t.title}</h2>
            </div>
            <ProgressBar value={p.total ? p.done / p.total : 0} />
            {k === "learn" && mine.length === 0 && <RoadmapButton topicId={t.id} done={!!t.roadmapAt} />}
            <div className="space-y-1">
              <h3 className="eyebrow">Checklist</h3>
              <Checklist key={keyOf(steps)} items={steps} kind={k} topicId={t.id} />
            </div>
            <div className="space-y-1">
              <h3 className="eyebrow">Resources</h3>
              <Checklist key={keyOf(links)} items={links} kind={k} topicId={t.id} mode="resources" />
            </div>
            <NoteSection owner={{ type: "topic", id: t.id }} label="My notes" />
            <DeleteTopic id={t.id} title={t.title} />
          </section>
        );
      })}

      <section className="space-y-s2 border-t border-border pt-s3">
        <p className="eyebrow">{topics.length ? "Not in a topic yet" : "Items"}</p>
        <Checklist key={keyOf(loose)} items={loose} kind={k} topicId={null} />
      </section>
    </main>
  );
}
