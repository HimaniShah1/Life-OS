"use client";
import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ASPECT_LABEL, ASPECT_RATIO, clampView, coverScale, cropRect, frameFor, outputSize, type Aspect, type View } from "@/lib/photos/crop";

const ASPECTS: Aspect[] = ["portrait", "landscape", "square"];

/**
 * Pan and zoom a photo inside a frame of the chosen shape, preview the result, then hand back the cropped WebP.
 * Drag to pan, pinch or use the slider or buttons to zoom. The saved file is exactly what the frame shows.
 */
export default function ImageCropper({
  file,
  defaultAspect,
  onCancel,
  onDone,
  busy = false,
  confirmLabel = "Save",
  error = "",
}: {
  file: File;
  defaultAspect: Aspect;
  onCancel: () => void;
  onDone: (blob: Blob, aspect: Aspect) => void;
  busy?: boolean;
  confirmLabel?: string;
  error?: string;
}) {
  const [aspect, setAspect] = useState<Aspect>(defaultAspect);
  const [url, setUrl] = useState("");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 });
  const [step, setStep] = useState<"crop" | "preview">("crop");
  const [result, setResult] = useState<{ blob: Blob; url: string } | null>(null);
  const [fail, setFail] = useState("");
  const [box, setBox] = useState({ w: 340, h: 420 });
  const imgRef = useRef<HTMLImageElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; zoom: number } | null>(null);

  useEffect(() => {
    let stale = false; // React may run this twice in development; only the live run may report
    const u = URL.createObjectURL(file);
    setUrl(u);
    setFail("");
    const im = new Image();
    im.onload = () => !stale && setDims({ w: im.naturalWidth, h: im.naturalHeight });
    im.onerror = () => !stale && setFail("This browser cannot open that photo. If it is a HEIC from an iPhone, share it as JPEG or pick another.");
    im.src = u;
    return () => {
      stale = true;
      URL.revokeObjectURL(u);
    };
  }, [file]);

  useEffect(() => {
    const measure = () => setBox({ w: Math.min(420, window.innerWidth - 32), h: Math.max(200, Math.min(window.innerHeight * 0.5, 520)) });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const frame = useMemo(() => frameFor(aspect, box.w, box.h), [aspect, box]);
  const apply = useCallback((v: View) => dims && setView(clampView(dims.w, dims.h, frame, v)), [dims, frame]);
  useEffect(() => { if (dims) setView((v) => clampView(dims.w, dims.h, frame, v)); }, [dims, frame]);

  const zoomTo = (z: number) => {
    const k = z / view.zoom;
    apply({ zoom: z, x: view.x * k, y: view.y * k });
  };

  function down(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: view.zoom };
    }
  }
  function move(e: React.PointerEvent) {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()];
      const z = pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.d);
      const k = Math.min(8, Math.max(1, z)) / view.zoom;
      apply({ zoom: z, x: view.x * k, y: view.y * k });
    } else if (pointers.current.size === 1) {
      apply({ ...view, x: view.x + (e.clientX - prev.x), y: view.y + (e.clientY - prev.y) });
    }
  }
  function up(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
  }
  function wheel(e: React.WheelEvent) {
    zoomTo(view.zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
  }
  function key(e: React.KeyboardEvent) {
    const step = e.shiftKey ? 30 : 10;
    const d: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (d[e.key]) { e.preventDefault(); apply({ ...view, x: view.x + d[e.key][0], y: view.y + d[e.key][1] }); }
    if (e.key === "+" || e.key === "=") zoomTo(view.zoom * 1.1);
    if (e.key === "-") zoomTo(view.zoom / 1.1);
  }

  async function makePreview() {
    if (!dims || !imgRef.current) return;
    const r = cropRect(dims.w, dims.h, frame, view);
    const out = outputSize(r);
    const canvas = document.createElement("canvas");
    canvas.width = out.width;
    canvas.height = out.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return setFail("This browser cannot crop photos.");
    ctx.drawImage(imgRef.current, r.sx, r.sy, r.sw, r.sh, 0, 0, out.width, out.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.88));
    if (!blob) return setFail("Could not prepare that photo. Try a different one.");
    setResult({ blob, url: URL.createObjectURL(blob) });
    setStep("preview");
  }
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  const s = dims ? coverScale(dims.w, dims.h, frame) * view.zoom : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="max-h-dvh w-full max-w-lg space-y-s2 overflow-y-auto rounded-t-2xl bg-bg p-s3 md:rounded-2xl">
        <div>
          <p className="eyebrow">{step === "crop" ? "Step 1 of 2" : "Step 2 of 2"}</p>
          <h2 className="text-2xl">{step === "crop" ? "Frame your photo" : "How it will look"}</h2>
        </div>

        {step === "crop" && (
          <>
            <div role="radiogroup" aria-label="Shape" className="flex gap-s3 border-b border-border text-sm">
              {ASPECTS.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={aspect === a} onClick={() => { setAspect(a); setView({ zoom: 1, x: 0, y: 0 }); }} className={`-mb-px border-b-2 pb-2 ${aspect === a ? "border-text font-medium" : "border-transparent text-muted"}`}>
                  {ASPECT_LABEL[a]}
                </button>
              ))}
            </div>
            <div className="flex justify-center">
              <div
                tabIndex={0}
                aria-label="Crop area. Drag to move, pinch or use the slider to zoom."
                onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel} onKeyDown={key}
                className="relative cursor-grab touch-none select-none overflow-hidden rounded-lg bg-black outline-none ring-offset-2 focus-visible:ring-2 focus-visible:ring-text active:cursor-grabbing"
                style={{ width: frame.w, height: frame.h }}
              >
                {url && dims && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    ref={imgRef} src={url} alt="" draggable={false}
                    className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                    style={{ width: dims.w * s, height: dims.h * s, transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px)` }}
                  />
                )}
                {/* Rule-of-thirds guide, so it is clear what the frame keeps. */}
                <div className="pointer-events-none absolute inset-0 border border-white/70" />
                <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-white/30" />
                <div className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-white/30" />
                <div className="pointer-events-none absolute inset-x-0 top-1/3 h-px bg-white/30" />
                <div className="pointer-events-none absolute inset-x-0 top-2/3 h-px bg-white/30" />
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button type="button" aria-label="Zoom out" onClick={() => zoomTo(view.zoom / 1.15)} className="flex h-9 w-9 items-center justify-center rounded-full border border-border"><Minus size={16} /></button>
              <input type="range" aria-label="Zoom" min="1" max="4" step="0.01" value={Math.min(4, view.zoom)} onChange={(e) => zoomTo(Number(e.target.value))} className="flex-1 accent-black" />
              <button type="button" aria-label="Zoom in" onClick={() => zoomTo(view.zoom * 1.15)} className="flex h-9 w-9 items-center justify-center rounded-full border border-border"><Plus size={16} /></button>
            </div>
            <p className="text-xs text-muted">Drag the photo to choose what shows. The frame is the final picture.</p>
          </>
        )}

        {step === "preview" && result && (
          <div className="space-y-s2">
            <div className="flex items-end gap-s2">
              {[
                { label: "Goal tile", cls: "aspect-[4/5] w-28" },
                { label: "List", cls: "aspect-square w-20" },
                { label: "Banner", cls: "aspect-[16/8] w-40" },
              ].map((p) => (
                <figure key={p.label} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={result.url} alt="" className={`${p.cls} rounded-lg object-cover`} />
                  <figcaption className="text-xs text-muted">{p.label}</figcaption>
                </figure>
              ))}
            </div>
            <p className="text-xs text-muted">The picture is saved exactly as framed. Other places show it inside their own shapes.</p>
          </div>
        )}

        {(fail || error) && <p role="alert" className="text-sm text-behind">{fail || error}</p>}
        <div className="flex items-center gap-s2 pt-1">
          {step === "crop" ? (
            <button type="button" disabled={!dims} onClick={makePreview} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-40">Preview</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => result && onDone(result.blob, aspect)} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-50">{busy ? "Saving" : confirmLabel}</button>
              <button type="button" disabled={busy} onClick={() => setStep("crop")} className="rounded-full border border-border px-5 py-2.5 text-sm">Adjust</button>
            </>
          )}
          <button type="button" disabled={busy} onClick={onCancel} className="ml-auto text-sm text-muted">Cancel</button>
        </div>
      </div>
    </div>
  );
}
