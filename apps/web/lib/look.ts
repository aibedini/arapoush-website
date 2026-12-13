import { anchorOf, SECTION_SPACES, type SectionLook, type SectionSpace } from "@arapoush/schema";

/** Site colour tokens a section background may name instead of a colour value. */
export const LOOK_TOKENS = ["navy", "navy-2", "ink", "cream", "paper", "chip", "sky", "sky-deep"] as const;

const DEVICES = ["desktop", "tablet", "mobile"] as const;
const LOCALES = ["fa", "en", "tr"] as const;
const space = (v: unknown): SectionSpace | undefined => (SECTION_SPACES as readonly string[]).includes(String(v)) ? (v as SectionSpace) : undefined;
const pick = <T extends string>(v: unknown, of: readonly T[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is T => of.includes(x as T)))] : []);

/** A background as CSS: a site token (`navy`), a hex colour, or rgb()/hsl() with plain numbers. Anything else is dropped. */
export function lookColour(v: unknown): string | undefined {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return undefined;
  if ((LOOK_TOKENS as readonly string[]).includes(s)) return `var(--${s})`;
  if (/^#[0-9a-f]{3,8}$/.test(s)) return s;
  if (/^(rgb|hsl)a?\([\d.,%\s/deg]+\)$/.test(s)) return s;
  return undefined;
}

/** A section's look from content, with everything the page can't use removed. Undefined when nothing is set. */
export function readLook(raw: unknown): SectionLook | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const device = (d: unknown) => {
    const o = d && typeof d === "object" ? (d as Record<string, unknown>) : {};
    const v = { spaceBefore: space(o.spaceBefore), spaceAfter: space(o.spaceAfter) };
    return v.spaceBefore || v.spaceAfter ? v : undefined;
  };
  const img = r.backgroundImage as { src?: unknown; width?: unknown; height?: unknown } | undefined;
  const look: SectionLook = {
    background: lookColour(r.background) ? String(r.background).trim().toLowerCase() : undefined,
    backgroundImage: img && typeof img.src === "string" && /^\/(images|media)\//.test(img.src) ? { src: img.src, width: Number(img.width) || undefined, height: Number(img.height) || undefined } : undefined,
    ink: r.ink === "light" || r.ink === "dark" ? r.ink : undefined,
    spaceBefore: space(r.spaceBefore),
    spaceAfter: space(r.spaceAfter),
    width: r.width === "contained" ? "contained" : undefined,
    anchor: anchorOf({ anchor: typeof r.anchor === "string" ? r.anchor : "" }) || undefined,
    hideOn: pick(r.hideOn, DEVICES),
    hideLocales: pick(r.hideLocales, LOCALES),
    tablet: device(r.tablet),
    mobile: device(r.mobile),
  };
  if (!look.hideOn?.length) delete look.hideOn;
  if (!look.hideLocales?.length) delete look.hideLocales;
  for (const k of Object.keys(look) as (keyof SectionLook)[]) if (look[k] === undefined) delete look[k];
  return Object.keys(look).length ? look : undefined;
}
