"use client";
import { Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useDialog } from "@/components/ConfirmDialog";
import ImageCropper from "@/components/ImageCropper";
import type { Aspect } from "@/lib/photos/crop";

/** Adds a brand new image: pick, crop, preview, save. */
export function AddImage() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(blobs: Record<Aspect, Blob>, aspect: Aspect) {
    setBusy(true);
    setError("");
    const fd = new FormData();
    for (const a of Object.keys(blobs) as Aspect[]) fd.set(a, blobs[a], `${a}.webp`);
    fd.set("name", name.trim() || file?.name.replace(/\.[^.]+$/, "") || "Image");
    fd.set("aspect", aspect);
    try {
      const res = await fetch("/api/images", { method: "POST", body: fd });
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "The upload failed.");
      setFile(null);
      setName("");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Tennis court" aria-label="Image name" className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-sm" />
      <button type="button" onClick={() => input.current?.click()} className="flex items-center gap-1 rounded-full bg-text px-4 py-2 text-sm font-medium text-surface"><Plus size={16} strokeWidth={1.5} /> Add image</button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) setFile(f); }} />
      {file && <ImageCropper file={file} defaultAspect="portrait" busy={busy} error={error} onCancel={() => setFile(null)} onDone={save} confirmLabel="Save image" />}
    </div>
  );
}

export function ImageActions({ id, name, inUse }: { id: number; name: string; inUse: number }) {
  const router = useRouter();
  const { confirm } = useDialog();
  const [error, setError] = useState("");
  async function call(init: RequestInit) {
    setError("");
    const res = await fetch(`/api/images/${id}`, init);
    if (!res.ok) return setError(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? "That did not work.");
    router.refresh();
  }
  return (
    <div className="space-y-1">
      <input aria-label={`Name of ${name}`} defaultValue={name} className="w-full rounded-lg border border-border bg-surface px-2 py-1 text-xs" onBlur={(e) => e.target.value.trim() && e.target.value !== name && call({ method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: e.target.value }) })} />
      <p className="flex items-center justify-between text-xs text-muted">
        <span>{inUse === 0 ? "Not used yet" : `Used in ${inUse} place${inUse === 1 ? "" : "s"}`}</span>
        <button type="button" aria-label={`Delete ${name}`} title="Delete" className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-bg hover:text-behind" onClick={async () => { if (await confirm({ title: `Delete ${name}?`, body: inUse ? `${inUse} place${inUse === 1 ? "" : "s"} will show a plain tile instead.` : undefined, confirmLabel: "Delete", danger: true })) void call({ method: "DELETE" }); }}><Trash2 size={15} strokeWidth={1.5} /></button>
      </p>
      {error && <p role="alert" className="text-xs text-behind">{error}</p>}
    </div>
  );
}

export function BindingPicker({ bindingKey, label, value, images }: { bindingKey: string; label: string; value: number | null; images: { id: number; name: string }[] }) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <label className="flex items-center justify-between gap-3 py-3 text-sm">
      <span>{label}</span>
      <span className="flex flex-col items-end">
        <select
          className="max-w-48 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
          defaultValue={value ?? ""}
          onChange={async (e) => {
            setError("");
            const res = await fetch("/api/image-bindings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ key: bindingKey, imageId: e.target.value ? Number(e.target.value) : null }) });
            if (!res.ok) return setError("Could not save that choice.");
            router.refresh();
          }}
        >
          <option value="">Automatic</option>
          {images.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </select>
        {error && <span role="alert" className="text-xs text-behind">{error}</span>}
      </span>
    </label>
  );
}
