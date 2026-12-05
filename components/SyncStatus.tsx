"use client";
import { CloudOff, LogIn } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { droppedErrors, getQueue, type QueueState } from "@/lib/offline/queue";

const send: typeof fetch = (i, n) => fetch(i, n);

/** Replays queued writes on open, on reconnect and every 30 s while any wait. Says what is happening. */
export default function SyncStatus() {
  const router = useRouter();
  const [s, setS] = useState<QueueState>({ pending: 0, needsSignIn: false });
  const [refused, setRefused] = useState<string[]>([]);

  useEffect(() => {
    const q = getQueue();
    const unsub = q.subscribe(setS);
    const run = async () => {
      const before = (await q.state()).pending;
      if (before === 0) return;
      const r = await q.replay(send);
      const errors = droppedErrors(r);
      if (errors.length) setRefused(errors); // e.g. a promise refused because the week filled up while offline
      if (r.sent > 0 || r.dropped > 0) router.refresh();
    };
    run();
    const onVisible = () => document.visibilityState === "visible" && run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(run, 30_000);
    return () => {
      unsub();
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [router]);

  if (refused.length && s.pending === 0) {
    return (
      <div role="alert" className="fixed inset-x-0 top-0 z-50 flex items-start justify-center gap-2 bg-behind px-3 py-2 text-xs text-white">
        <span>Not saved: {refused.join(" ")}</span>
        <button type="button" onClick={() => setRefused([])} className="rounded bg-white/20 px-2 py-0.5 underline">OK</button>
      </div>
    );
  }
  if (s.pending === 0) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-2 bg-text px-3 py-2 text-xs text-surface">
      {s.needsSignIn ? (
        <>
          <LogIn size={14} strokeWidth={1.5} />
          <span>Sign in again to sync</span>
          <button type="button" onClick={() => location.reload()} className="rounded bg-white/20 px-2 py-0.5 underline">Sign in</button>
        </>
      ) : (
        <>
          <CloudOff size={14} strokeWidth={1.5} />
          <span>{s.pending} change{s.pending === 1 ? "" : "s"} waiting to sync</span>
        </>
      )}
    </div>
  );
}
