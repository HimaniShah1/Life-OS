"use client";
import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ASPECT_LABEL, ASPECT_RATIO, clampView, coverScale, cropRect, frameFor, outputSize, type Aspect, type View } from "@/lib/photos/crop";

const ASPECTS: Aspect[] = ["portrait", "landscape", "square"];
const USED_FOR: Record<Aspect, string> = { portrait: "Tall tiles", landscape: "Banners and Home", square: "Small tiles and lists" };
const FLAT: View = { zoom: 1, x: 0, y: 0 };

/**
 * Frame one photo three times, once per shape. Each shape keeps its own pan and zoom, so setting one never moves the others.
 * Drag to pan, pinch or use the slider or buttons to zoom. Each saved file is exactly what its frame shows.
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
  /** One cropped WebP per shape, and the shape the user started on. */
  onDone: (blobs: Record<Aspect, Blob>, primary: Aspect) => void;
  busy?: boolean;
  confirmLabel?: string;
  error?: string;
}) {
  const [aspect, setAspect] = useState<Aspect>(defaultAspect);
  const [url, setUrl] = useState("");
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [views, setViews] = useState<Record<Aspect, View>>({ portrait: FLAT, landscape: FLAT, square: FLAT });
  const [touched, setTouched] = useState<Aspect[]>([]);
  const view = views[aspect];
  const setView = useCallback((v: View | ((p: View) => View)) => setViews((all) => ({ ...all, [aspect]: typeof v === "function" ? v(all[aspect]) : v })), [aspect]);
  const [step, setStep] = useState<"crop" | "preview">("crop");
  const [results, setResults] = useState<Record<Aspect, { blob: Blob; url: string }> | null>(null);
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
  const apply = useCallback((v: View) => { if (!dims) return; setView(clampView(dims.w, dims.h, frame, v)); setTouched((t) => (t.includes(aspect) ? t : [...t, aspect])); }, [dims, frame, aspect, setView]);
  useEffect(() => { if (dims) setView((v) => clampView(dims.w, dims.h, frame, v)); }, [dims, frame, setView]);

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

  /** Crops the photo once per shape, each with its own framing. */
  async function makePreview() {
    if (!dims || !imgRef.current) return;
    const out = {} as Record<Aspect, { blob: Blob; url: string }>;
    for (const a of ASPECTS) {
      const r = cropRect(dims.w, dims.h, frameFor(a, box.w, box.h), views[a]);
      const size = outputSize(r);
      const canvas = document.createElement("canvas");
      canvas.width = size.width;
      canvas.height = size.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return setFail("This browser cannot crop photos.");
      ctx.drawImage(imgRef.current, r.sx, r.sy, r.sw, r.sh, 0, 0, size.width, size.height);
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", 0.88));
      if (!blob) return setFail("Could not prepare that photo. Try a different one.");
      out[a] = { blob, url: URL.createObjectURL(blob) };
    }
    setResults(out);
    setStep("preview");
  }
  useEffect(() => () => { if (results) Object.values(results).forEach((x) => URL.revokeObjectURL(x.url)); }, [results]);

  const s = dims ? coverScale(dims.w, dims.h, frame) * view.zoom : 1;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 md:items-center" role="dialog" aria-modal="true" aria-label="Crop photo">
      <div className="max-h-dvh w-full max-w-lg space-y-s2 overflow-y-auto rounded-t-2xl bg-bg p-s3 md:rounded-2xl">
        <div>
          <p className="eyebrow">{step === "crop" ? "Step 1 of 2" : "Step 2 of 2"}</p>
          <h2 className="text-2xl">{step === "crop" ? "Frame your photo" : "How it will look"}</h2>
          {step === "crop" && <p className="mt-1 text-sm text-muted">Each shape keeps its own framing. Set one, then switch tabs to set the others.</p>}
        </div>

        {step === "crop" && (
          <>
            <div role="radiogroup" aria-label="Shape" className="flex gap-s3 border-b border-border text-sm">
              {ASPECTS.map((a) => (
                <button key={a} type="button" role="radio" aria-checked={aspect === a} onClick={() => setAspect(a)} className={`-mb-px border-b-2 pb-2 ${aspect === a ? "border-text font-medium" : "border-transparent text-muted"}`}>
                  {ASPECT_LABEL[a]}{touched.includes(a) && <span className="ml-1.5 text-xs text-muted" aria-label="framed">✓</span>}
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
            <p className="text-xs text-muted">{USED_FOR[aspect]}. Drag the photo to choose what shows. The frame is the final picture. A shape you leave alone is centred.</p>
          </>
        )}

        {step === "preview" && results && (
          <div className="space-y-s2">
            <div className="flex flex-wrap items-end gap-s2">
              {ASPECTS.map((a) => (
                <figure key={a} className="space-y-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={results[a].url} alt="" className={`${a === "portrait" ? "aspect-[4/5] w-24" : a === "square" ? "aspect-square w-24" : "aspect-video w-44"} rounded-lg object-cover`} />
                  <figcaption className="text-xs text-muted"><span className="font-medium text-text">{ASPECT_LABEL[a]}</span><br />{USED_FOR[a]}</figcaption>
                </figure>
              ))}
            </div>
            <p className="text-xs text-muted">Each place uses the framing made for its shape. Change one later and the others stay as they are.</p>
          </div>
        )}

        {(fail || error) && <p role="alert" className="text-sm text-behind">{fail || error}</p>}
        <div className="flex items-center gap-s2 pt-1">
          {step === "crop" ? (
            <button type="button" disabled={!dims} onClick={makePreview} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-40">Preview</button>
          ) : (
            <>
              <button type="button" disabled={busy} onClick={() => results && onDone({ portrait: results.portrait.blob, landscape: results.landscape.blob, square: results.square.blob }, defaultAspect)} className="rounded-full bg-text px-5 py-2.5 text-sm font-medium text-surface disabled:opacity-50">{busy ? "Saving" : confirmLabel}</button>
              <button type="button" disabled={busy} onClick={() => setStep("crop")} className="rounded-full border border-border px-5 py-2.5 text-sm">Adjust</button>
            </>
          )}
          <button type="button" disabled={busy} onClick={onCancel} className="ml-auto text-sm text-muted">Cancel</button>
        </div>
      </div>
    </div>
  );
}
