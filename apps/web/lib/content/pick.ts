/** Client-safe helpers for content images (no server imports). */
export type Img = { src: string; width: number; height: number; alt?: string };

/** Finds an item by id, so content order can change without breaking the design's slots. */
export const byId = <T extends { id: string }>(list: T[] | undefined, id: string): T | undefined => list?.find((x) => x.id === id);

/**
 * Alt text for a content image: what the operator wrote in OPEX (image → متن جایگزین), else the
 * fallback (usually the caption or title next to it). Raw content keeps alt per language; another
 * language's alt is never used, since a screen reader would read it in the wrong voice.
 */
export function altOf(img: { alt?: unknown } | null | undefined, fallback: string, locale?: string): string {
  const a = img?.alt;
  if (typeof a === "string") return a.trim() || fallback;
  if (a && typeof a === "object" && locale) {
    const v = (a as Record<string, unknown>)[locale];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return fallback;
}
