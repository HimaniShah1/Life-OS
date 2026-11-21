import Link from "next/link";
import PhotoSlot from "@/components/PhotoSlot";
import { KIND_INFO, LIBRARY_KINDS } from "@/lib/domain/library";

export default function Library() {
  return (
    <main className="mx-auto max-w-3xl space-y-s2 p-s2 md:p-s4">
      <h1 className="text-3xl">Library</h1>
      <div className="grid gap-s2 md:grid-cols-2">
        {LIBRARY_KINDS.map((k) => (
          <Link key={k} href={`/library/${k}`} className="relative isolate flex h-40 flex-col justify-end overflow-hidden rounded-2xl p-s2 text-white">
            <div className="absolute inset-0 -z-10"><PhotoSlot slot={KIND_INFO[k].slot} className="h-full w-full" /></div>
            <div className="absolute inset-0 -z-10 bg-gradient-to-t from-black/75 to-black/10" />
            <h2 className="text-3xl">{KIND_INFO[k].title}</h2>
            <p className="text-sm text-white/85">{KIND_INFO[k].blurb}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
