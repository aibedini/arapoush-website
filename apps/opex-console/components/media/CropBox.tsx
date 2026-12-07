"use client";

import { useEffect, useRef, useState } from "react";

/** A crop rectangle in pixels of the image (natural size). */
export type Rect = { x: number; y: number; w: number; h: number };
type Handle = "move" | "nw" | "ne" | "sw" | "se";

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The largest rectangle of `aspect` (w / h) centred in a `w`×`h` image; the whole image without one. */
export function fitRect(w: number, h: number, aspect: number | null): Rect {
  if (!aspect) return { x: 0, y: 0, w, h };
  const cw = Math.min(w, Math.round(h * aspect));
  const ch = Math.min(h, Math.round(cw / aspect));
  return { x: Math.round((w - cw) / 2), y: Math.round((h - ch) / 2), w: cw, h: ch };
}

/**
 * Drag-to-crop over an image. `value` and `onChange` are in the image's own pixels
 * (`naturalWidth`×`naturalHeight`), whatever size `src` is drawn at, so a small preview can stand
 * in for a large original. Drag the box to move it, a corner to resize; with `aspect` the corners
 * keep that ratio. Keyboard: arrows move, Shift+arrows resize (10 px; Alt for 1 px).
 */
export function CropBox({ src, naturalWidth: W, naturalHeight: H, aspect = null, value, onChange, label = "ناحیهٔ برش" }: { src: string; naturalWidth: number; naturalHeight: number; aspect?: number | null; value: Rect; onChange: (r: Rect) => void; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: Rect } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setScale(el.clientWidth / W);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [W]);

  const MIN = Math.max(8, Math.round(Math.min(W, H) / 50));
  /** Resizes `r` from corner `handle` by (dx, dy) image pixels, inside the image and the ratio. */
  const resize = (r: Rect, handle: Exclude<Handle, "move">, dx: number, dy: number): Rect => {
    const west = handle === "nw" || handle === "sw";
    const north = handle === "nw" || handle === "ne";
    // The fixed corner stays put.
    const fx = west ? r.x + r.w : r.x;
    const fy = north ? r.y + r.h : r.y;
    let w = clamp(r.w + (west ? -dx : dx), MIN, west ? fx : W - fx);
    let h = clamp(r.h + (north ? -dy : dy), MIN, north ? fy : H - fy);
    if (aspect) {
      // Follow the larger move, then fit inside the room left.
      if (Math.abs(dx) >= Math.abs(dy * aspect)) h = w / aspect;
      else w = h * aspect;
      const maxW = west ? fx : W - fx;
      const maxH = north ? fy : H - fy;
      if (w > maxW) {
        w = maxW;
        h = w / aspect;
      }
      if (h > maxH) {
        h = maxH;
        w = h * aspect;
      }
    }
    w = Math.round(w);
    h = Math.round(h);
    return { x: west ? fx - w : fx, y: north ? fy - h : fy, w, h };
  };
  const move = (r: Rect, dx: number, dy: number): Rect => ({ ...r, x: Math.round(clamp(r.x + dx, 0, W - r.w)), y: Math.round(clamp(r.y + dy, 0, H - r.h)) });

  const down = (handle: Handle) => (e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, start: value };
  };
  const pointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !scale) return;
    const dx = (e.clientX - d.x) / scale;
    const dy = (e.clientY - d.y) / scale;
    onChange(d.handle === "move" ? move(d.start, dx, dy) : resize(d.start, d.handle, dx, dy));
  };
  const up = () => void (drag.current = null);

  const key = (e: React.KeyboardEvent) => {
    const step = e.altKey ? 1 : Math.max(10, Math.round(W / 100));
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!dir) return;
    e.preventDefault();
    const [dx, dy] = [dir[0]! * step, dir[1]! * step];
    onChange(e.shiftKey ? resize(value, "se", dx, dy) : move(value, dx, dy));
  };

  const s = scale || 0;
  const thirds = { position: "absolute", inset: 0, pointerEvents: "none" } as const;
  return (
    <div className="crop-box" ref={box} onPointerMove={pointerMove} onPointerUp={up} onPointerCancel={up} style={{ aspectRatio: `${W} / ${H}`, ["--r" as string]: W / H }}>
      <img src={src} alt="" draggable={false} />
      {s > 0 && (
        <div
          className="crop-rect"
          role="group"
          tabIndex={0}
          aria-label={`${label}: ${value.w}×${value.h} پیکسل، از ${value.x}،${value.y}. با کلیدهای جهت جابه‌جا کنید و با Shift اندازه را عوض کنید.`}
          onKeyDown={key}
          onPointerDown={down("move")}
          style={{ left: value.x * s, top: value.y * s, width: value.w * s, height: value.h * s }}
        >
          <span aria-hidden="true" style={{ ...thirds, borderInline: "1px solid rgb(255 255 255 / 35%)", marginInline: "33.33%" }} />
          <span aria-hidden="true" style={{ ...thirds, borderBlock: "1px solid rgb(255 255 255 / 35%)", marginBlock: "33.33%" }} />
          {(["nw", "ne", "sw", "se"] as const).map((h) => (
            <span key={h} className={`crop-h ${h}`} aria-hidden="true" onPointerDown={down(h)} />
          ))}
        </div>
      )}
    </div>
  );
}
