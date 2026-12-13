import type { GroupField, ListField } from "./fields.ts";
import { LOCALES, type Locale } from "./fields.ts";
import { isCssColour } from "./buttons.ts";
import { fontStack, type FontSettings } from "./fonts.ts";
import { getAt } from "./paths.ts";

/**
 * Text styles (`global.site` → `textStyles`): font, size, weight and colour of any one text on the
 * site, picked in the visual editor. A style names the text by its field (`entry` + `path`, the path
 * without its `@locale`), so it follows the text in every language; the font is chosen per language
 * (each script has its own faces) and the size per device.
 *
 * The site matches each style to the element that shows that field's text (the same whole-text match
 * the visual editor uses) with a small inline script, and styles it with one CSS rule. Fonts download
 * only when a styled text on the page uses them (@font-face).
 */
export type TextDevice = "desktop" | "tablet" | "mobile";
export type TextStyle = {
  entry: string;
  path: string;
  font?: Partial<Record<Locale, string>>;
  size?: Partial<Record<TextDevice, number>>;
  weight?: number;
  color?: string;
  /** Letter case and alignment are not here on purpose: they belong to the design of the section. */
};

/** Built-in faces a text may use (already part of the site), besides uploaded families. */
export const TEXT_FONTS: Record<string, { label: string; stack: string }> = {
  sans: { label: "متن زبان (پیش‌فرض)", stack: "var(--font-sans)" },
  vazir: { label: "وزیرمتن", stack: 'var(--font-vazir), var(--font-helvetica), Tahoma, sans-serif' },
  helvetica: { label: "Helvetica Neue", stack: "var(--font-helvetica), var(--font-vazir), Arial, sans-serif" },
  inter: { label: "Inter", stack: "var(--font-inter), var(--font-vazir), Arial, sans-serif" },
  mark: { label: "JetBrains Mono", stack: "var(--font-jetbrains), var(--font-vazir), monospace" },
};

/** Site colour tokens a text colour may name (same names as the site's CSS variables). */
export const TEXT_COLOUR_TOKENS = ["navy", "navy-2", "ink", "cream", "paper", "chip", "sky", "sky-deep"] as const;

export const TEXT_SIZE = { min: 8, max: 200 } as const;
export const TEXT_WEIGHTS = [300, 400, 500, 600, 700, 800, 900] as const;
/** Breakpoints of the site (same as the section look: SectionFrame.module.css). */
const MEDIA: Record<Exclude<TextDevice, "desktop">, string> = { tablet: "(max-width: 1099px)", mobile: "(max-width: 767px)" };

const sizeField = (label: string) => ({ kind: "number" as const, min: TEXT_SIZE.min, max: TEXT_SIZE.max, unit: "px", label });

export const TEXT_STYLES_FIELD: ListField = {
  kind: "list",
  max: 500,
  label: "سبک متن‌ها",
  help: "فونت، اندازه، ضخامت و رنگ متن‌هایی که در ویرایشگر بصری سبک گرفته‌اند. از خود ویرایشگر بصری عوض کنید.",
  of: {
    kind: "group",
    fields: {
      entry: { kind: "text", localized: false, max: 80, required: true, label: "Entry" },
      path: { kind: "text", localized: false, max: 300, required: true, label: "Field" },
      font: { kind: "group", label: "Font per language", fields: Object.fromEntries(LOCALES.map((l) => [l, { kind: "text", localized: false, max: 40, label: l }])) },
      size: { kind: "group", label: "Size per device", fields: { desktop: sizeField("Desktop"), tablet: sizeField("Tablet"), mobile: sizeField("Mobile") } },
      weight: { kind: "number", integer: true, min: 100, max: 900, label: "Weight" },
      color: { kind: "text", localized: false, max: 40, color: true, label: "Colour" },
    },
  } satisfies GroupField,
};

/** The field a style names: a text path without its language (`/hero/title@fa` → `/hero/title`). */
export const textStylePath = (path: string) => path.replace(/@(fa|en|tr)$/, "");

const ENTRY_RE = /^[a-z][a-z0-9_.-]{0,79}$/i;
const PATH_RE = /^(\/[A-Za-z0-9_.-]*(\[(\d{1,4}|[A-Za-z0-9_-]{1,40}=[^\]"'<>\\]{1,80})\])*)+$/;

/** A text colour as CSS: a site token, or a hex / rgb() colour. Anything else is dropped. */
export function textColour(v: unknown): string | undefined {
  const s = String(v ?? "").trim().toLowerCase();
  if (!s) return undefined;
  if ((TEXT_COLOUR_TOKENS as readonly string[]).includes(s)) return `var(--${s})`;
  return isCssColour(s) ? s : undefined;
}

/** CSS font-family for a text font id (built-in or uploaded); undefined when unknown. */
export function textFontStack(id: string | undefined, fonts: FontSettings | undefined): string | undefined {
  if (!id) return undefined;
  if (TEXT_FONTS[id]) return TEXT_FONTS[id]!.stack;
  return fontStack(id, fonts);
}

const size = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= TEXT_SIZE.min && v <= TEXT_SIZE.max ? Math.round(v * 10) / 10 : undefined);

/** Styles from content with everything unsafe or empty removed (no CSS injection, no stray fields). */
export function readTextStyles(raw: unknown): TextStyle[] {
  if (!Array.isArray(raw)) return [];
  const out: TextStyle[] = [];
  const seen = new Set<string>();
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const entry = String(o.entry ?? "");
    const path = textStylePath(String(o.path ?? ""));
    if (!ENTRY_RE.test(entry) || !PATH_RE.test(path) || seen.has(`${entry}|${path}`)) continue;
    const s: TextStyle = { entry, path };
    const font = Object.fromEntries(LOCALES.map((l) => [l, (o.font as Record<string, unknown> | undefined)?.[l]]).filter(([, v]) => typeof v === "string" && /^[a-z0-9][a-z0-9-]{0,39}$/i.test(v as string)));
    if (Object.keys(font).length) s.font = font as TextStyle["font"];
    const sz = Object.fromEntries((["desktop", "tablet", "mobile"] as const).map((d) => [d, size((o.size as Record<string, unknown> | undefined)?.[d])]).filter(([, v]) => v !== undefined));
    if (Object.keys(sz).length) s.size = sz as TextStyle["size"];
    if (typeof o.weight === "number" && (TEXT_WEIGHTS as readonly number[]).includes(o.weight)) s.weight = o.weight;
    if (textColour(o.color)) s.color = String(o.color).trim().toLowerCase();
    if (!s.font && !s.size && !s.weight && !s.color) continue;
    seen.add(`${entry}|${path}`);
    out.push(s);
  }
  return out;
}

/** CSS for one style under `selector`: base (desktop) declarations, then tablet and mobile sizes. */
export function textStyleRule(selector: string, s: TextStyle, locale: Locale, fonts: FontSettings | undefined): string {
  const d: string[] = [];
  const font = textFontStack(s.font?.[locale], fonts);
  if (font) d.push(`font-family:${font}!important`);
  if (s.size?.desktop) d.push(`font-size:${s.size.desktop}px!important`);
  if (s.weight) d.push(`font-weight:${s.weight}!important`);
  const c = textColour(s.color);
  if (c) d.push(`color:${c}!important`, `-webkit-text-fill-color:${c}!important`);
  let css = d.length ? `${selector}{${d.join(";")}}` : "";
  for (const dev of ["tablet", "mobile"] as const) if (s.size?.[dev]) css += `@media ${MEDIA[dev]}{${selector}{font-size:${s.size[dev]}px!important}}`;
  return css;
}

/** Uploaded families the styles use in this language (their @font-face rules are needed). */
export const textStyleFonts = (styles: TextStyle[], locale: Locale) => new Set(styles.map((s) => s.font?.[locale]).filter((x): x is string => !!x && !TEXT_FONTS[x]));

/**
 * What the site needs for one language: the CSS (rule `i` styles `[data-ts="i"]`) and, per rule, the
 * text it matches on the page. `read(entry)` returns the entry's published data. Styles whose text is
 * missing in this language are left out.
 */
export function textStylePlan(raw: unknown, locale: Locale, read: (entry: string) => unknown, fonts: FontSettings | undefined): { css: string; targets: [number, string][]; fonts: Set<string> } {
  const styles = readTextStyles(raw);
  const targets: [number, string][] = [];
  let css = "";
  const used: TextStyle[] = [];
  for (const s of styles) {
    let v: unknown;
    try {
      const data = read(s.entry);
      v = getAt(data, s.path);
    } catch {
      continue;
    }
    const text = typeof v === "string" ? v : v && typeof v === "object" ? (v as Record<string, unknown>)[locale] : undefined;
    if (typeof text !== "string" || !text.trim()) continue;
    const i = targets.length;
    const rule = textStyleRule(`[data-ts="${i}"]`, s, locale, fonts);
    if (!rule) continue;
    targets.push([i, text]);
    css += rule;
    used.push(s);
  }
  return { css, targets, fonts: textStyleFonts(used, locale) };
}

/** The targets as JSON for `<script type="application/json" id="opex-ts">` (safe inside HTML). */
export const textStyleData = (targets: [number, string][]) => JSON.stringify(targets).replace(/</g, "\\u003c");

/**
 * The inline script that marks the styled texts (`data-ts`), the same whole-text match as the visual
 * editor, whitespace and Persian digits normalised: a text node equal to a styled text marks its
 * element, and a text element whose children together spell it (a heading split into words) is
 * marked whole. Cheap by design: texts far from every target's length are skipped unread, and after
 * the first pass only nodes added to the page are looked at (debounced). It reads the targets from
 * `#opex-ts`, so a client navigation to another language (new targets) re-marks the page.
 */
export const TEXT_STYLE_RUNNER = `(function(){if(window.__opexTs)return;window.__opexTs=1;var F="۰۱۲۳۴۵۶۷۸۹",A="٠١٢٣٤٥٦٧٨٩",raw=null,M={},lo=1e9,hi=0,Q="h1,h2,h3,h4,h5,h6,p,a,button,li,dt,dd,blockquote,figcaption,label,span,strong,em,small";function n(s){return s.replace(/[\\u200e\\u200f]/g,"").replace(/[۰-۹٠-٩]/g,function(d){var i=F.indexOf(d);return String(i<0?A.indexOf(d):i)}).replace(/\\s+/g," ").trim()}function load(){var d=document.getElementById("opex-ts"),r=d?d.textContent:"[]";if(r===raw)return false;raw=r;M={};lo=1e9;hi=0;try{JSON.parse(r).forEach(function(t){var k=n(t[1]);if(k.length>1){M[k]=String(t[0]);lo=Math.min(lo,k.length);hi=Math.max(hi,k.length)}})}catch(x){}var o=document.querySelectorAll("[data-ts]");for(var z=0;z<o.length;z++)o[z].removeAttribute("data-ts");return true}function hit(v){if(!v)return;var l=v.length;if(l<lo||l>hi*2+40)return;return M[n(v)]}function set(el,k){if(el&&k!==undefined&&!el.hasAttribute("data-ts")&&!/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|OPTION)$/.test(el.tagName))el.setAttribute("data-ts",k)}function mark(root){if(!hi)return;var w=document.createTreeWalker(root,4),c;while(c=w.nextNode())set(c.parentElement,hit(c.nodeValue));var e=root.querySelectorAll?root.querySelectorAll(Q):[];for(var j=e.length-1;j>=0;j--){var el=e[j];if(!el.children.length||el.hasAttribute("data-ts"))continue;var k=hit(el.textContent);if(k!==undefined&&!el.querySelector("[data-ts]"))set(el,k)}}load();mark(document.body);var q,P=[];new MutationObserver(function(r){for(var i=0;i<r.length;i++)for(var a=r[i].addedNodes,j=0;j<a.length;j++)P.push(a[j]);clearTimeout(q);q=setTimeout(function(){var l=P;P=[];if(load())return mark(document.body);for(var i=0;i<l.length;i++){var x=l[i];if(!x.isConnected)continue;if(x.nodeType===3)set(x.parentElement,hit(x.nodeValue));else if(x.nodeType===1)mark(x)}},150)}).observe(document.body,{childList:true,subtree:true})})();`;
