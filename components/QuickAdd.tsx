"use client";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { getClientToday } from "@/lib/clientDate";
import { defaultDates } from "@/lib/domain/quickadd";
import type { AreaKey } from "@/lib/domain/areas";
import type { Horizon } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

/** One field. Enter saves. Area and dates come from the horizon. */
export default function QuickAdd({
  horizon,
  parentId,
  area,
  autoFocus,
  placeholder,
  onDone,
}: {
  horizon: Horizon;
  parentId?: number | null;
  area?: AreaKey;
  autoFocus?: boolean;
  placeholder?: string;
  onDone?: () => void;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t || busy.current) return;
    busy.current = true;
    setError("");
    const id = crypto.randomUUID();
    const res = await mutate({
      method: "POST",
      url: "/api/goals",
      id,
      body: { title: t, horizon, parentId: parentId ?? null, area, clientOpId: id, ...defaultDates(horizon, getClientToday()) },
    });
    busy.current = false;
    if (!res.ok) return setError(res.error);
    setTitle("");
    if (!res.queued) router.refresh();
    onDone?.();
  }

  return (
    <form onSubmit={submit} className="space-y-1">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus={autoFocus}
        enterKeyHint="done"
        maxLength={200}
        aria-label={`New ${horizon} goal`}
        placeholder={placeholder ?? `Add a ${horizon === "day" ? "task for today" : `${horizon} goal`}, press Enter`}
        className="w-full rounded-lg border border-border bg-surface px-3 py-3 text-sm outline-none focus:border-text"
      />
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </form>
  );
}
