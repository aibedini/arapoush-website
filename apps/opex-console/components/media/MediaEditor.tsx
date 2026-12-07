"use client";

import { useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { useAction } from "@/lib/hooks";
import { num } from "@/lib/fa";
import { Dialog, ErrorNote } from "../ui";
import { CropBox, fitRect, type Rect } from "./CropBox";
import { assetUrl, COMPRESS, MediaSrc, type Asset, type Compress } from "./asset";

/** Ratio presets (width / height). `null` is a free crop. */
export const RATIOS: [string, number | null][] = [
  ["آزاد", null],
  ["۱:۱", 1],
  ["۴:۳", 4 / 3],
  ["۳:۲", 3 / 2],
  ["۱۶:۹", 16 / 9],
  ["۲۱:۹", 21 / 9],
  ["۳:۴", 3 / 4],
  ["۲:۳", 2 / 3],
  ["۹:۱۶", 9 / 16],
];

type Rotate = 0 | 90 | 180 | 270;
export type EditResult = Asset & { url: string };

/** Draws `img` rotated (clockwise) and flipped, as the API does, into a preview at most `max` px wide. */
async function transformed(img: HTMLImageElement, size: { w: number; h: number }, rotate: Rotate, flipH: boolean, flipV: boolean, max = 1600) {
  const turn = rotate === 90 || rotate === 270;
  // Crop pixels are the stored file's; the preview may be drawn smaller.
  const w = turn ? size.h : size.w;
  const h = turn ? size.w : size.h;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const pw = turn ? img.naturalHeight : img.naturalWidth;
  const ph = turn ? img.naturalWidth : img.naturalHeight;
  const c = document.createElement("canvas");
  c.width = Math.round(pw * k);
  c.height = Math.round(ph * k);
  const ctx = c.getContext("2d")!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(img, (-img.naturalWidth * k) / 2, (-img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  return { url: blob ? URL.createObjectURL(blob) : c.toDataURL(), w, h };
}

/**
 * Edit an image from the media library: crop (free or to a ratio), rotate, flip, rename. The API
 * keeps the original as it is (pages that use it stay the same) and saves the result as a new copy.
 */
export function MediaEditor({ asset, open, onClose, onSaved, onRenamed, saveLabel = "ذخیره به‌صورت کپی تازه" }: { asset: Asset; open: boolean; onClose: () => void; onSaved: (a: EditResult) => void; onRenamed?: (name: string) => void; saveLabel?: string }) {
  const source = useContext(MediaSrc)(asset);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [rotate, setRotate] = useState<Rotate>(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [view, setView] = useState<{ url: string; w: number; h: number } | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const [custom, setCustom] = useState({ w: "", h: "" });
  const [crop, setCrop] = useState<Rect | null>(null);
  const [name, setName] = useState(asset.original_name);
  const [compress, setCompress] = useState<Compress>("original");
  const save = useAction();
  const rename = useAction();

  useEffect(() => {
    if (!open) return;
    const i = new Image();
    i.decoding = "async";
    i.onload = () => setImg(i);
    i.src = source;
    setName(asset.original_name);
    return () => void (i.onload = null);
  }, [open, source, asset.original_name]);

  // The frame the crop reads: rotated and flipped like the API will.
  useEffect(() => {
    if (!img) return;
    let url: string | null = null;
    let live = true;
    transformed(img, { w: asset.width ?? img.naturalWidth, h: asset.height ?? img.naturalHeight }, rotate, flipH, flipV).then((v) => {
      if (!live) return URL.revokeObjectURL(v.url);
      url = v.url;
      setView(v);
      setCrop(fitRect(v.w, v.h, ratio));
    });
    return () => {
      live = false;
      if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
    };
    // `ratio` resets the crop on its own below; a new frame always starts from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, rotate, flipH, flipV]);

  const pickRatio = (r: number | null) => {
    setRatio(r);
    if (view) setCrop(fitRect(view.w, view.h, r));
  };
  const customRatio = (w: string, h: string) => {
    setCustom({ w, h });
    const a = Number(w) / Number(h);
    if (Number(w) > 0 && Number(h) > 0 && Number.isFinite(a)) pickRatio(a);
  };

  const whole = !!view && !!crop && crop.x === 0 && crop.y === 0 && crop.w === view.w && crop.h === view.h;
  const changed = rotate !== 0 || flipH || flipV || !whole || compress !== "original";
  const presetActive = useMemo(() => RATIOS.find(([, r]) => r === ratio)?.[0] ?? null, [ratio]);

  const submit = async () => {
    if (!view || !crop) return;
    const r = await save.run(() =>
      api<EditResult>(`/v1/manage/media/${asset.id}/edit`, {
        body: { rotate, flip_h: flipH, flip_v: flipV, crop: whole ? undefined : { x: crop.x, y: crop.y, width: crop.w, height: crop.h }, name: name.trim() && name.trim() !== asset.original_name ? name.trim() : undefined, compress },
      }),
    );
    if (r) onSaved(r);
  };
  const saveName = async () => {
    const r = await rename.run(() => api<{ original_name: string }>(`/v1/manage/media/${asset.id}`, { method: "PATCH", body: { name: name.trim() } }), "نام ذخیره شد.");
    if (r) onRenamed?.(r.original_name);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`ویرایش «${asset.original_name}»`}
      wide
      footer={
        <>
          <span className="small muted" style={{ marginInlineEnd: "auto" }}>
            {crop ? `خروجی: ${num(crop.w)}×${num(crop.h)} پیکسل` : ""}
          </span>
          <button type="button" className="btn" onClick={onClose}>
            انصراف
          </button>
          <button type="button" className="btn primary" disabled={!view || save.busy || !changed} onClick={submit}>
            {save.busy ? "در حال ذخیره…" : saveLabel}
          </button>
        </>
      }
    >
      <div className="media-editor">
        <div className="me-stage">{view && crop ? <CropBox src={view.url} naturalWidth={view.w} naturalHeight={view.h} aspect={ratio} value={crop} onChange={setCrop} /> : <div className="skeleton" style={{ blockSize: 320 }} aria-label="در حال بارگذاری تصویر" />}</div>
        <div className="me-side stack">
          <fieldset className="me-group">
            <legend>نسبت برش</legend>
            <div className="row">
              {RATIOS.map(([l, r]) => (
                <button key={l} type="button" className={`btn sm${presetActive === l ? " primary" : ""}`} aria-pressed={presetActive === l} onClick={() => pickRatio(r)}>
                  {l}
                </button>
              ))}
            </div>
            <div className="row">
              <label className="f" style={{ flex: 1 }}>
                <span>نسبت دلخواه: پهنا</span>
                <input type="number" min={1} inputMode="numeric" value={custom.w} onChange={(e) => customRatio(e.target.value, custom.h)} placeholder="1200" dir="ltr" />
              </label>
              <label className="f" style={{ flex: 1 }}>
                <span>ارتفاع</span>
                <input type="number" min={1} inputMode="numeric" value={custom.h} onChange={(e) => customRatio(custom.w, e.target.value)} placeholder="630" dir="ltr" />
              </label>
            </div>
            <button type="button" className="btn sm ghost" disabled={!view} onClick={() => view && setCrop(fitRect(view.w, view.h, ratio))}>
              برگرداندن برش
            </button>
          </fieldset>
          <fieldset className="me-group">
            <legend>چرخش و قرینه</legend>
            <div className="row">
              <button type="button" className="btn sm" onClick={() => setRotate((r) => ((r + 270) % 360) as Rotate)}>
                ↺ ۹۰° چپ
              </button>
              <button type="button" className="btn sm" onClick={() => setRotate((r) => ((r + 90) % 360) as Rotate)}>
                ↻ ۹۰° راست
              </button>
              <button type="button" className={`btn sm${flipH ? " primary" : ""}`} aria-pressed={flipH} onClick={() => setFlipH((v) => !v)}>
                قرینهٔ افقی
              </button>
              <button type="button" className={`btn sm${flipV ? " primary" : ""}`} aria-pressed={flipV} onClick={() => setFlipV((v) => !v)}>
                قرینهٔ عمودی
              </button>
            </div>
          </fieldset>
          <label className="f">
            <span>نام فایل</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </label>
          <button type="button" className="btn sm" disabled={rename.busy || !name.trim() || name.trim() === asset.original_name} onClick={saveName}>
            فقط تغییر نام همین فایل
          </button>
          <label className="f">
            <span>فشرده‌سازی کپی</span>
            <select value={compress} onChange={(e) => setCompress(e.target.value as Compress)}>
              {COMPRESS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <p className="small muted">
            فایل اصلی دست نمی‌خورد، چون صفحه‌هایی که از آن استفاده می‌کنند نباید عوض شوند. نتیجه به‌صورت یک کپی تازه با نشانی جدا ذخیره می‌شود. نشانی فعلی: <code dir="ltr">{assetUrl(asset)}</code>
          </p>
          <ErrorNote error={save.error ?? rename.error} />
          {rename.done && (
            <div className="note ok" role="status">
              {rename.done}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
