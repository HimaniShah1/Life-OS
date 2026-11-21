"use client";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AddSlot() {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/slots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label }) });
    if (!res.ok) {
      const b = (await res.json().catch(() => null)) as { error?: string } | null;
      return setError(b?.error ?? "Could not add that slot.");
    }
    setLabel("");
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
      <input
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        placeholder="New photo slot, e.g. Adventure"
        className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
      />
      <button className="flex items-center gap-1 rounded-lg bg-text px-3 py-2 text-sm text-surface">
        <Plus size={16} strokeWidth={1.5} /> Add slot
      </button>
      {error && <p role="alert" className="w-full text-sm text-behind">{error}</p>}
    </form>
  );
}
