"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useDialog } from "./ConfirmDialog";
import type { GoalStatus } from "@/lib/domain/types";
import { mutate } from "@/lib/mutate";

const NOTE: Partial<Record<GoalStatus, string>> = {
  dropped: "You dropped this. It stays in your history and no longer counts toward progress.",
  skipped: "You skipped this. It stays in your history and no longer counts toward progress.",
  carried_forward: "The unfinished part of this was carried into a later week.",
};

/** Skip, drop and reopen. Dropping never deletes: the goal and what was done on it stay in the history. */
export default function GoalActions({ id, status, leaf }: { id: number; status: GoalStatus; leaf: boolean }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [error, setError] = useState("");
  async function act(action: "skip" | "drop" | "reopen") {
    setError("");
    if (action === "drop" && !(await confirm({ title: leaf ? "Drop this?" : "Drop this and every unfinished step under it?", body: "They stay in your history.", confirmLabel: "Drop", danger: true }))) return;
    const res = await mutate({ method: "POST", url: `/api/goals/${id}/actions`, body: { action } });
    if (!res.ok) return setError(res.error);
    router.refresh();
  }
  const open = status === "planned" || status === "in_progress";
  const closed = status === "dropped" || status === "skipped";
  if (!open && !closed && !NOTE[status]) return null;
  return (
    <section className="space-y-2 border-t border-border pt-s2">
      {NOTE[status] && <p className="text-sm text-muted">{NOTE[status]}</p>}
      <div className="flex items-center gap-s3 text-sm">
        {open && leaf && <button type="button" onClick={() => act("skip")} className="text-muted underline underline-offset-4">Skip this one</button>}
        {open && <button type="button" onClick={() => act("drop")} className="text-muted underline underline-offset-4">Drop</button>}
        {closed && <button type="button" onClick={() => act("reopen")} className="font-medium underline underline-offset-4">Put it back on the plan</button>}
      </div>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </section>
  );
}
