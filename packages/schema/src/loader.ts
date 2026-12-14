import type { GroupField } from "./fields.ts";

/**
 * The site's first-visit loading screen (`global.site` → `loader`), chosen in the console
 * («لودینگ سایت»). Shown once per browser session, never with reduced motion, never in the visual
 * editor, and never longer than the loader's own time cap.
 */
export const LOADER_STYLES = {
  logo: "لوگوی سینماتیک: دایرهٔ لوگو کامل می‌شود و به منوی بالا می‌رود",
  extrusion: "لایه‌ها: لوگو با پیشرفت بارگذاری آشکار می‌شود و صفحه در سه لایه کنار می‌رود",
  minimal: "ساده و سریع: دایرهٔ لوگو کوچک کامل می‌شود و محو می‌شود",
  none: "بدون لودینگ: صفحه بی‌درنگ نمایش داده می‌شود",
} as const;
export type LoaderStyle = keyof typeof LOADER_STYLES;

export const LOADER_SCOPES = {
  home: "فقط صفحهٔ اصلی",
  all: "اولین صفحه‌ای که بازدیدکننده باز می‌کند",
} as const;
export type LoaderScope = keyof typeof LOADER_SCOPES;

export type LoaderSettings = { style?: LoaderStyle; scope?: LoaderScope };
export const LOADER_DEFAULTS: Required<LoaderSettings> = { style: "logo", scope: "home" };

export const LOADER_FIELD: GroupField = {
  kind: "group",
  label: "لودینگ سایت",
  help: "صفحهٔ بارگذاری اولین بازدید. هر بازدیدکننده آن را یک بار در هر نشست می‌بیند.",
  fields: {
    style: { kind: "enum", values: Object.keys(LOADER_STYLES), label: "مدل" },
    scope: { kind: "enum", values: Object.keys(LOADER_SCOPES), label: "کجا نمایش داده شود" },
  },
};

/** The stored choice with unknown or missing values replaced by the defaults. */
export function loaderOf(v: LoaderSettings | null | undefined): Required<LoaderSettings> {
  const style = v?.style && v.style in LOADER_STYLES ? v.style : LOADER_DEFAULTS.style;
  const scope = v?.scope && v.scope in LOADER_SCOPES ? v.scope : LOADER_DEFAULTS.scope;
  return { style, scope };
}

/**
 * The Arapoush mark (the circle and the red flag of logo.png) as vector shapes, so a loader can draw
 * it. Units are pixels of the 290 × 105 logo image: the mark's box starts at x 185, y 6.
 * The ring is drawn clockwise from its right end (3 o'clock) round to the top.
 */
export const LOGO_MARK = {
  viewBox: "0 6 100 91",
  /** Where the mark sits in the full logo image, as fractions of its width and height. */
  box: { left: 185 / 290, top: 6 / 105, width: 100 / 290, height: 91 / 105 },
  center: { x: 44.5, y: 51.5 },
  radius: 37.75,
  stroke: 12.5,
  ring: "M82.23 52.82A37.75 37.75 0 1 1 47.13 13.84",
  /** Length of the ring path (272° of the circle), for stroke drawing. */
  ringLength: 179.2,
  flag: "M49.5 8.5L95 49.5H53L48.5 53.5L44 49L49.5 43.5Z",
  colours: { ink: "#1c0d1a", light: "#f9fafc", red: "#bf2028" },
} as const;
