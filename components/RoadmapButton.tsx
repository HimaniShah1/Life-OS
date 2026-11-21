"use client";
import { Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** One tap, once per topic. Needs a connection, so it does not use the offline queue. */
export default function RoadmapButton({ topicId, done }: { topicId: number; done: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    if (busy) return;
    if (!navigator.onLine) return setError("The roadmap needs a connection.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/roadmap", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ topicId }), redirect: "manual" });
      if (res.type === "opaqueredirect") throw new Error("Sign in again, then retry.");
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "Could not make a roadmap.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a roadmap.");
    } finally {
      setBusy(false);
    }
  }

  if (done) return null;
  return (
    <div className="space-y-1">
      <button type="button" onClick={go} disabled={busy} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-60">
        <Sparkles size={16} strokeWidth={1.5} />
        {busy ? "Building your roadmap" : "Suggest a roadmap"}
      </button>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </div>
  );
}
