"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { LibraryKind } from "@/lib/domain/library";
import { mutate } from "@/lib/mutate";

export default function AddTopic({ kind }: { kind: LibraryKind }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await mutate({ method: "POST", url: "/api/library", body: { type: "topic", kind, name } });
    if (!res.ok) return setError(res.error);
    setName("");
    setError("");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="space-y-1">
      <input value={name} onChange={(e) => setName(e.target.value)} aria-label="New topic" placeholder="New topic, press Enter" className="w-full rounded-lg border border-border bg-surface px-3 py-3 text-sm" />
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </form>
  );
}
