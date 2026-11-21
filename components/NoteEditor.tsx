"use client";
import { useRef, useState } from "react";
import { mutate } from "@/lib/mutate";

/** A plain note. Saves when you leave the box, and shows when it has. */
export default function NoteEditor({ ownerType, ownerId, initial, label = "Notes" }: { ownerType: "goal" | "topic" | "item"; ownerId: number; initial: string; label?: string }) {
  const [body, setBody] = useState(initial);
  const saved = useRef(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  async function save() {
    if (body === saved.current) return;
    setState("saving");
    const res = await mutate({ method: "POST", url: "/api/notes", body: { ownerType, ownerId, body } });
    if (!res.ok) {
      setError(res.error);
      return setState("error");
    }
    saved.current = body;
    setState("saved");
  }

  return (
    <label className="block space-y-1">
      <span className="flex items-center justify-between text-sm font-medium">
        {label}
        <span className="text-xs font-normal text-muted" aria-live="polite">
          {state === "saving" ? "Saving" : state === "saved" ? "Saved" : state === "error" ? error : ""}
        </span>
      </span>
      <textarea
        value={body}
        onChange={(e) => { setBody(e.target.value); setState("idle"); }}
        onBlur={save}
        rows={4}
        maxLength={20000}
        className="w-full rounded-xl border border-border bg-surface p-3 text-sm outline-none focus:border-text"
        placeholder="Write anything you want to remember"
      />
    </label>
  );
}
