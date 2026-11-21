"use client";
import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { resizeImage } from "@/lib/photos/resize";

export default function ChangePhoto({ slot, label }: { slot: string; label: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onPick(file: File | undefined) {
    if (!file) return;
    setError("");
    if (!navigator.onLine) return setError("Photo uploads need a connection. Try again when you are online.");
    setBusy(true);
    try {
      const blob = await resizeImage(file);
      const fd = new FormData();
      fd.set("file", blob, `${slot}.webp`);
      const res = await fetch(`/api/photos/${slot}`, { method: "PUT", body: fd });
      if (res.redirected || res.type === "opaqueredirect") throw new Error("Sign in again, then retry.");
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "The upload failed. Your old photo is still there.");
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The upload failed. Your old photo is still there.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div className="absolute bottom-2 right-2 z-10 flex max-w-[85%] flex-col items-end gap-1">
      {error && (
        <p role="alert" className="rounded-lg bg-surface px-3 py-2 text-xs text-behind shadow">
          {error}
        </p>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        aria-label={`Change ${label} photo`}
        className="flex items-center gap-1 rounded-full bg-surface/90 px-3 py-2 text-xs font-medium text-text shadow backdrop-blur disabled:opacity-60"
      >
        <Camera size={14} strokeWidth={1.5} />
        {busy ? "Uploading" : "Change photo"}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => onPick(e.target.files?.[0])} />
    </div>
  );
}
