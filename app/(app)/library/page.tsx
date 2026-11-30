import Link from "next/link";
import Photo from "@/components/Photo";
import { getDb } from "@/lib/db";
import { listItems, listTopics } from "@/lib/db/library";
import { KIND_INFO, LIBRARY_KINDS, kindBinding, topicProgress } from "@/lib/domain/library";
import { getImageBindings } from "@/lib/server/data";

export default async function Library() {
  const db = getDb();
  const bindings = await getImageBindings();
  const stats = await Promise.all(
    LIBRARY_KINDS.map(async (k) => {
      const [topics, items] = await Promise.all([listTopics(db, k), listItems(db, k)]);
      return { k, topics: topics.length, ...topicProgress(items) };
    }),
  );
  return (
    <main className="mx-auto max-w-3xl space-y-s3 p-s2 md:p-s4">
      <header>
        <p className="eyebrow">What I want to know, see and live</p>
        <h1 className="text-4xl">Library</h1>
      </header>
      <div className="grid gap-s2 md:grid-cols-2">
        {stats.map(({ k, topics, done, total }) => (
          <Link key={k} href={`/library/${k}`} className="relative isolate flex h-44 flex-col justify-end overflow-hidden rounded-2xl p-s3 text-white">
            <div className="absolute inset-0 -z-10"><Photo id={bindings[kindBinding(k)] ?? null} label={KIND_INFO[k].title} shape="landscape" className="h-full w-full" /></div>
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/80 via-black/25 to-black/10" />
            <h2 className="text-3xl">{KIND_INFO[k].title}</h2>
            <p className="text-sm text-white/85">{total === 0 ? KIND_INFO[k].blurb : `${done} of ${total} done${topics ? ` · ${topics} topic${topics === 1 ? "" : "s"}` : ""}`}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
