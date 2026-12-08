import type { GroupField } from "./fields.ts";

/**
 * Site-wide button colours (`global.site` → `buttons`). Every `.btn` on the site reads its colours from
 * one of these styles; an empty field keeps the designed colour. Rendered as `--b-<style>-<part>`
 * custom properties on :root (see `buttonCss`), which `app/globals.css` reads with the defaults.
 */
export const BUTTON_STYLES = {
  primary: "دکمهٔ اصلی (تیره)",
  secondary: "دکمهٔ دوم (روشن روی زمینهٔ روشن)",
  light: "دکمهٔ روشن روی زمینهٔ تیره",
  outlineLight: "دکمهٔ خطی روی زمینهٔ تیره",
  ghost: "دکمهٔ بی‌زمینه",
} as const;
export type ButtonStyle = keyof typeof BUTTON_STYLES;

export const BUTTON_PARTS = {
  bg: "رنگ زمینه",
  fg: "رنگ متن",
  border: "رنگ حاشیه",
  hoverBg: "رنگ زمینه با نشانگر (هاور)",
  hoverFg: "رنگ متن با نشانگر (هاور)",
  hoverBorder: "رنگ حاشیه با نشانگر (هاور)",
} as const;
export type ButtonPart = keyof typeof BUTTON_PARTS;

export type ButtonColours = Partial<Record<ButtonPart, string>>;
export type ButtonSettings = Partial<Record<ButtonStyle, ButtonColours>>;

const STYLE_FIELD: GroupField = {
  kind: "group",
  fields: Object.fromEntries(Object.entries(BUTTON_PARTS).map(([k, label]) => [k, { kind: "text", localized: false, max: 40, color: true, label }])),
};

export const BUTTONS_FIELD: GroupField = {
  kind: "group",
  label: "رنگ دکمه‌های سایت",
  help: "رنگ همهٔ دکمه‌های سایت، برای هر سبک دکمه. خانهٔ خالی یعنی رنگ طراحی‌شده. رنگ متن را با زمینه پرکنتراست نگه دارید.",
  fields: Object.fromEntries(Object.entries(BUTTON_STYLES).map(([k, label]) => [k, { ...STYLE_FIELD, label }])),
};

/** Hex (#rgb, #rrggbb, #rrggbbaa), rgb()/rgba() or `transparent`: anything else is dropped (no CSS injection). */
export const isCssColour = (v: unknown): v is string =>
  typeof v === "string" &&
  (/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(v) ||
    /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+)\s*)?\)$/i.test(v) ||
    v === "transparent");

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** `:root{--b-primary-bg:…}` for the colours set in the console; "" when none are. */
export function buttonCss(buttons: ButtonSettings | undefined): string {
  if (!buttons) return "";
  const decls: string[] = [];
  for (const style of Object.keys(BUTTON_STYLES) as ButtonStyle[]) {
    for (const part of Object.keys(BUTTON_PARTS) as ButtonPart[]) {
      const v = buttons[style]?.[part]?.trim();
      if (isCssColour(v)) decls.push(`--b-${kebab(style)}-${kebab(part)}:${v}`);
    }
  }
  return decls.length ? `:root{${decls.join(";")}}` : "";
}
