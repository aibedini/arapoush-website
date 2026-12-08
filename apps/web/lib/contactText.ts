/** Contact page types and helpers, safe for client components (no file system, no content store). */
import type raw from "@/content/contact.json";

export type L = Record<string, string>;
export const t = (text: L | null | undefined, locale: string) => (text ? (text[locale] ?? text.en ?? "") : "");

export type HeroStyle = "split" | "banner";
export type DirectoryStyle = "tabs" | "grid";
export type LocationsStyle = "split" | "stacked";
/** What a place's picture row shows: the drawn map and the photo side by side, or one of them. */
export type PlaceMedia = "mapAndPhoto" | "map" | "photo";
/** Digits of the place's numbers in Persian: Latin (021-2642…) or Persian (۰۲۱-۲۶۴۲…). Other languages always use Latin. */
export type PlaceDigits = "latin" | "persian";
/** Map apps with their own colour; `other` is any app or site the operator names. */
export type RouteApp = "google" | "neshan" | "balad" | "waze" | "apple" | "osm" | "other";
export type Route = { app: RouteApp; name: L; url: string };
export type DeptIcon = "cart" | "palette" | "flask" | "shield" | "briefcase" | "chat" | "truck" | "user";

export type Person = { name: L; role: L; exts: string[]; mobiles?: string[] };
export type Department = { id: string; icon: DeptIcon; name: L; summary: L; phones: string[]; email: string; hours: L[]; people: Person[] };
export type Place = {
  id: string;
  name: L;
  address: L;
  query: string;
  postalCode: string;
  phones: string[];
  fax: string;
  telegram: string;
  geo: { lat: number | null; lng: number | null };
  /** Directions buttons, in order. Missing on entries saved before 2026-12-08 (they had `maps`). */
  routes?: Route[];
  media?: PlaceMedia;
  digits?: PlaceDigits;
  /** Before 2026-12-08: pasted links for the three Iranian-market apps. */
  maps?: { google?: string | null; neshan?: string | null; balad?: string | null };
};

type Raw = typeof raw;
export type Contact = Omit<Raw, "$comment" | "hero" | "directory" | "locations"> & {
  hero: Omit<Raw["hero"], "style"> & { style: HeroStyle };
  directory: Omit<Raw["directory"], "style" | "departments"> & { style: DirectoryStyle; departments: Department[] };
  locations: Omit<Raw["locations"], "style" | "places"> & { style: LocationsStyle; places: Place[] };
};

/** Persian and Arabic digits as Latin ones (numbers may be typed either way in the console). */
export const toLatin = (s: string) => s.replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660));

/**
 * `tel:` link for an Iranian number as written on the page ("021-26420120", "0912-775-0625").
 * A range such as "028-32848035-9" dials its first number.
 */
export function telHref(display: string) {
  const parts = toLatin(display)
    .split("-")
    .map((p) => p.replace(/\D/g, ""));
  if (parts.length > 2 && parts.at(-1)!.length <= 2 && parts.at(-2)!.length >= 6) parts.pop();
  const digits = parts.join("");
  return `tel:${digits.startsWith("0") ? `+98${digits.slice(1)}` : digits}`;
}

export type MapLink = { id: RouteApp; name: string; href: string };

const APP_NAMES: Record<Exclude<RouteApp, "other">, { fa: string; en: string }> = {
  google: { fa: "گوگل‌مپ", en: "Google Maps" },
  neshan: { fa: "نشان", en: "Neshan" },
  balad: { fa: "بلد", en: "Balad" },
  waze: { fa: "ویز", en: "Waze" },
  apple: { fa: "اپل مپ", en: "Apple Maps" },
  osm: { fa: "اوپن‌استریت‌مپ", en: "OpenStreetMap" },
};

/** The buttons a place had before routes were a list: Google Maps, Neshan and Balad. */
export const legacyRoutes = (p: Pick<Place, "maps">): Route[] => (["google", "neshan", "balad"] as const).map((app) => ({ app, name: {}, url: p.maps?.[app] ?? "" }));

/** A link built from the coordinates (or, for Google Maps, Waze and Apple Maps, the address search) when none was pasted. */
function builtHref(app: RouteApp, p: Place): string | null {
  const { lat, lng } = p.geo;
  const at = typeof lat === "number" && typeof lng === "number";
  const q = encodeURIComponent(at ? `${lat},${lng}` : p.query);
  switch (app) {
    case "google":
      return `https://www.google.com/maps/search/?api=1&query=${q}`;
    case "waze":
      return at ? `https://waze.com/ul?ll=${lat},${lng}&navigate=yes` : p.query ? `https://waze.com/ul?q=${q}` : null;
    case "neshan":
      return at ? `https://neshan.org/maps/@${lat},${lng},16z,0p` : null;
    case "balad":
      return at ? `https://balad.ir/location?latitude=${lat}&longitude=${lng}&zoom=16` : null;
    case "apple":
      return at ? `https://maps.apple.com/?ll=${lat},${lng}&q=${encodeURIComponent(p.query || `${lat},${lng}`)}` : p.query ? `https://maps.apple.com/?q=${q}` : null;
    case "osm":
      return at ? `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}` : null;
    default:
      return null;
  }
}

/** Only web links open from a button (no `javascript:` or other schemes from content). */
const safe = (url: string) => (/^https?:\/\//i.test(url.trim()) ? url.trim() : "");

/**
 * Directions buttons of a place, in the operator's order. A pasted link wins; otherwise the app's
 * link is built from the coordinates, and Google Maps (and Waze, Apple Maps) search the address. A
 * button with neither is left out. The button text is the operator's, else the app's name.
 */
export function mapLinks(p: Place, locale: string): MapLink[] {
  const fa = locale === "fa";
  const links: MapLink[] = [];
  for (const r of p.routes ?? legacyRoutes(p)) {
    const href = safe(r.url ?? "") || builtHref(r.app, p);
    const known = r.app !== "other" ? APP_NAMES[r.app] : null;
    const name = t(r.name, locale) || (known ? (fa ? known.fa : known.en) : "");
    if (href && name) links.push({ id: r.app, name, href });
  }
  return links;
}

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
/** A number as the place shows it: Persian digits on the Persian page when the place asks for them, else Latin. */
export const placeDigits = (text: string, p: Pick<Place, "digits">, locale: string) => (locale === "fa" && p.digits === "persian" ? toLatin(text).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]!) : toLatin(text));
