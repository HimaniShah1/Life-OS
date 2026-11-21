// The maths behind the cropper. Pure, so it can be tested without a browser.

export type Aspect = "portrait" | "landscape" | "square";
export const ASPECT_RATIO: Record<Aspect, number> = { portrait: 4 / 5, landscape: 16 / 9, square: 1 };
export const ASPECT_LABEL: Record<Aspect, string> = { portrait: "Portrait 4:5", landscape: "Wide 16:9", square: "Square" };

export interface Frame { w: number; h: number }
export interface View { zoom: number; x: number; y: number }
export interface Rect { sx: number; sy: number, sw: number; sh: number }

/** Scale at which the image just covers the frame. */
export const coverScale = (iw: number, ih: number, f: Frame) => Math.max(f.w / iw, f.h / ih);

/** Keeps the image covering the whole frame: no gaps at any edge. */
export function clampView(iw: number, ih: number, f: Frame, v: View): View {
  const zoom = Math.min(8, Math.max(1, v.zoom));
  const s = coverScale(iw, ih, f) * zoom;
  const maxX = Math.max(0, (iw * s - f.w) / 2);
  const maxY = Math.max(0, (ih * s - f.h) / 2);
  return { zoom, x: Math.min(maxX, Math.max(-maxX, v.x)), y: Math.min(maxY, Math.max(-maxY, v.y)) };
}

/** The part of the source image that sits inside the frame, in source pixels. */
export function cropRect(iw: number, ih: number, f: Frame, v: View): Rect {
  const c = clampView(iw, ih, f, v);
  const s = coverScale(iw, ih, f) * c.zoom;
  return {
    sx: (iw * s / 2 - f.w / 2 - c.x) / s,
    sy: (ih * s / 2 - f.h / 2 - c.y) / s,
    sw: f.w / s,
    sh: f.h / s,
  };
}

/** Output size: the crop's own pixels, capped so the long edge is at most `maxEdge`. Never upscales. */
export function outputSize(rect: Rect, maxEdge = 2000): { width: number; height: number } {
  const k = Math.min(1, maxEdge / Math.max(rect.sw, rect.sh));
  return { width: Math.max(1, Math.round(rect.sw * k)), height: Math.max(1, Math.round(rect.sh * k)) };
}

/** Fits a frame of the given aspect inside a box. */
export function frameFor(aspect: Aspect, maxW: number, maxH: number): Frame {
  const r = ASPECT_RATIO[aspect];
  let w = maxW;
  let h = w / r;
  if (h > maxH) { h = maxH; w = h * r; }
  return { w: Math.round(w), h: Math.round(h) };
}
