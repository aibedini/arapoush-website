import { createContext } from "react";

/** Media library asset, as `GET /v1/manage/media` lists it. */
export type Asset = { id: string; mime: string; bytes: number; width: number | null; height: number | null; original_name: string; status: string; scan: string | null; public: boolean; created_at: string; uploaded_by: string | null };

export const EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/avif": "avif",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
  "model/gltf-binary": "glb",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "font/woff2": "woff2",
  "font/woff": "woff",
  "font/ttf": "ttf",
  "font/otf": "otf",
};
export const assetUrl = (a: Asset) => `/media/${a.id}.${EXT[a.mime] ?? "webp"}`;
export const assetPreview = (a: Asset) => `/v1/manage/media/${a.id}.${EXT[a.mime] ?? "webp"}/raw`;
/** Where tiles and the editor read an asset's image from (stories swap in fixtures). */
export const MediaSrc = createContext(assetPreview);
/** Raster images the API can crop, rotate and flip (`POST /v1/manage/media/:id/edit`). */
export const editable = (a: Asset) => ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"].includes(a.mime);

/** How raster uploads are compressed (API `compress`). Remembered per browser. */
export const COMPRESS = [
  ["original", "بدون فشرده‌سازی (کیفیت اصل)"],
  ["standard", "استاندارد (WebP، کیفیت ۸۸)"],
  ["balanced", "متعادل (WebP، تا ۲۵۶۰ پیکسل)"],
  ["max", "حداکثر (WebP، تا ۱۹۲۰ پیکسل)"],
] as const;
export type Compress = (typeof COMPRESS)[number][0];
