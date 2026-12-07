import type { Field, GroupField } from "./fields.ts";

/**
 * What the visual editor (P12) may edit in place on the page, from an entry's schema and draft:
 * every text field (localized or not), every number and every image, each with its field path in
 * the form the console saves (`/a/b[2]/c@fa`). Locked texts and numbers are left out unless
 * `unlocked` (super admins), and so are fields that are not shown as text: ids, links, enums, switches, files.
 */
export type EditableLeaves = {
  texts: [path: string, value: string][];
  numbers: [path: string, value: number][];
  images: [path: string, src: string][];
};

const LOCS = ["fa", "en", "tr"];
const isLoc = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => LOCS.includes(k));
const isImagePath = (s: string) => /^\/(images|media|models)\//.test(s) || /^https?:\/\/\S+\.(png|jpe?g|webp|avif|gif|svg)(\?|$)/i.test(s);
/** Keys that hold identifiers or settings even when the schema was inferred as plain text. */
const NOT_TEXT = /^(id|key|slug|type|kind|href|url|link|anchor|icon|form|style|variant|model|color|colour|src|mime|target|rel|lang|locale)$/i;

/** Numbers that place or size things rather than being read on the page. */
const NOT_SHOWN_NUMBER = /^(width|height|w|h|x|y|z|left|right|top|bottom|order|rotate|rotation|scale|opacity|zoom|ratio|offset|delay|duration|speed)$/i;

export function editableLeaves(schema: GroupField | undefined, data: unknown, locale: string, opts: { unlocked?: boolean } = {}): EditableLeaves {
  const out: EditableLeaves = { texts: [], numbers: [], images: [] };
  const image = (v: unknown, p: string) => {
    if (typeof v === "string" && isImagePath(v)) out.images.push([p, v.split("?")[0]!]);
    else if (v && typeof v === "object" && typeof (v as { src?: unknown }).src === "string" && isImagePath((v as { src: string }).src)) out.images.push([p, (v as { src: string }).src.split("?")[0]!]);
  };

  /** No schema for this part (older or inferred data): localized strings and images only, as before. */
  const loose = (v: unknown, p: string, key: string) => {
    if (isLoc(v)) {
      if (typeof v[locale] === "string") out.texts.push([`${p}@${locale}`, v[locale] as string]);
      else image(v[locale], `${p}/${locale}`);
      return;
    }
    if (typeof v === "string") return isImagePath(v) ? image(v, p) : undefined;
    if (Array.isArray(v)) return v.forEach((x, i) => loose(x, `${p}[${i}]`, key));
    if (v && typeof v === "object") {
      image(v, p);
      for (const [k, x] of Object.entries(v)) if (k !== "src") loose(x, `${p}/${k}`, k);
    }
  };

  // Locked images stay listed: the console explains why they cannot be replaced.
  const walk = (f: Field | undefined, v: unknown, p: string, key: string, locked = false) => {
    if (v === undefined || v === null) return;
    if (!f) return loose(v, p, key);
    locked ||= !!f.locked && !opts.unlocked;
    switch (f.kind) {
      case "text":
        if (NOT_TEXT.test(key) || locked) return;
        if (f.localized) {
          if (isLoc(v) && typeof v[locale] === "string") out.texts.push([`${p}@${locale}`, v[locale] as string]);
        } else if (typeof v === "string") {
          if (isImagePath(v)) image(v, p);
          else out.texts.push([p, v]);
        }
        return;
      case "number":
        if (!locked && !NOT_SHOWN_NUMBER.test(key) && typeof v === "number" && Number.isFinite(v)) out.numbers.push([p, v]);
        return;
      case "image":
        if (f.perLocale && v && typeof v === "object" && !("src" in v)) {
          // { default, fa, … }: the page shows the locale's own image, else the default. A new
          // image picked here becomes that locale's own.
          const o = v as Record<string, unknown>;
          image(o[locale] ?? o.default, `${p}/${locale}`);
        } else image(v, p);
        return;
      case "group":
        if (typeof v !== "object" || Array.isArray(v)) return;
        image(v, p); // a group shaped like an image ({ src, width, height, alt })
        for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (k !== "src") walk(f.fields[k], x, `${p}/${k}`, k, locked);
        return;
      case "list":
        if (Array.isArray(v)) v.forEach((x, i) => walk(f.of, x, `${p}[${i}]`, key, locked));
        return;
      case "map":
        if (v && typeof v === "object" && !Array.isArray(v)) for (const [k, x] of Object.entries(v)) walk(f.of, x, `${p}/${k}`, k, locked);
        return;
      default:
        return; // boolean, enum, url, file: not shown as editable text
    }
  };

  walk(schema, data, "", "");
  return out;
}
