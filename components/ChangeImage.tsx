"use client";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { Aspect } from "@/lib/photos/crop";
import ImageCropper from "./ImageCropper";

/** Where a brand new image goes when the thing has no image yet. */
export type ImageTarget =
  | { kind: "area"; id: number }
  | { kind: "goal"; id: number }
  | { kind: "binding"; key: string }
  | { kind: "none" };

async function check(res: Response, fallback: string) {
  if (res.redirected || res.type === "opaqueredirect") throw new Error("Sign in again, then retry.");
  if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? fallback);
  return res;
}
const put = (url: string, body: unknown) =>
  fetch(url, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const patch = (url: string, body: unknown) =>
  fetch(url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/**
 * Pick a photo, frame it in the cropper, preview it, save it.
 * With an existing image the file is replaced in place, so every goal, area and tile that uses it updates together.
 */
export default function ChangeImage({ imageId, name, target, defaultAspect, onlyThisGoal, compact = false }: { imageId: number | null; name: string; target: ImageTarget; defaultAspect: Aspect; onlyThisGoal?: boolean; compact?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  function pick(f: File | undefined) {
    if (input.current) input.current.value = "";
    if (!f) return;
    setNote("");
    if (!navigator.onLine) return setNote("Photo uploads need a connection. Try again when you are online.");
    setError("");
    setFile(f);
  }

  async function save(blobs: Record<Aspect, Blob>, aspect: Aspect) {
    setBusy(true);
    setError("");
    try {
      const fd = new FormData();
      for (const a of Object.keys(blobs) as Aspect[]) fd.set(a, blobs[a], `${a}.webp`);
      fd.set("aspect", aspect);
      if (imageId != null && !onlyThisGoal) {
        await check(await fetch(`/api/images/${imageId}`, { method: "PUT", body: fd }), "The upload failed. Your old photo is still there.");
      } else {
        fd.set("name", name);
        const res = await check(await fetch("/api/images", { method: "POST", body: fd }), "The upload failed.");
        const made = (await res.json()) as { id: number };
        if (target.kind === "area") await check(await patch(`/api/life-areas/${target.id}`, { imageId: made.id }), "Saved the image but could not attach it.");
        if (target.kind === "goal") await check(await patch(`/api/goals/${target.id}`, { imageId: made.id }), "Saved the image but could not attach it.");
        if (target.kind === "binding") await check(await put("/api/image-bindings", { key: target.key, imageId: made.id }), "Saved the image but could not attach it.");
      }
      setFile(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload failed. Your old photo is still there.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className={`absolute z-10 flex max-w-[85%] flex-col items-end gap-1 ${compact ? "bottom-0.5 right-0.5" : "bottom-2 right-2"}`}>
        {note && <p role="alert" className="rounded-lg bg-surface px-3 py-2 text-xs text-behind shadow">{note}</p>}
        <button type="button" onClick={() => input.current?.click()} aria-label={`Change ${name} photo`} className={`flex items-center gap-1 rounded-full bg-surface/90 text-xs font-medium text-text shadow backdrop-blur ${compact ? "h-6 w-6 justify-center" : "px-3 py-2"}`}>
          <Camera size={14} strokeWidth={1.5} />
          {!compact && (imageId == null ? "Add photo" : "Change photo")}
        </button>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      </div>
      {file && <ImageCropper file={file} defaultAspect={defaultAspect} busy={busy} error={error} onCancel={() => setFile(null)} onDone={save} confirmLabel="Save photo" />}
    </>
  );
}
