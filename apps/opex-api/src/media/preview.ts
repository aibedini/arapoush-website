import { createHmac } from "node:crypto";
import type { Config } from "../config.ts";
import { safeEqual } from "../ids.ts";

/**
 * Signed preview URLs for unpublished media (E4). A draft that uses a new upload shows it in the
 * preview and the visual editor before publishing: the draft delivery adds `?pv=<exp>.<sig>` to
 * `/media/…` paths of assets that are not public yet, and `/media/:file` serves a clean asset for a
 * valid signature (private, no-store). The key is derived from the session secret.
 */
const sig = (config: Config, file: string, exp: number) => createHmac("sha256", `opex-preview-media:${config.SESSION_SECRET}`).update(`${file}.${exp}`).digest("base64url").slice(0, 32);

/** Valid for 1 to 2 hours; the expiry is rounded to the hour so URLs stay stable between requests. */
export function previewMediaToken(config: Config, file: string, now = Date.now()) {
  const exp = (Math.floor(now / 3_600_000) + 2) * 3600;
  return `${exp}.${sig(config, file, exp)}`;
}

export function validPreviewMedia(config: Config, file: string, pv: unknown, now = Date.now()) {
  const m = typeof pv === "string" ? /^(\d{10})\.([\w-]{32})$/.exec(pv) : null;
  if (!m) return false;
  const exp = Number(m[1]);
  return exp * 1000 > now && safeEqual(m[2]!, sig(config, file, exp));
}

const MEDIA_PATH = /\/media\/(ast_[0-9A-Z]{26}\.[a-z0-9]+)(?![\w.])/g;

/** Media files a JSON value refers to by `/media/…` path. */
export function mediaFiles(json: string) {
  return new Set([...json.matchAll(MEDIA_PATH)].map((m) => m[1]!));
}

/** The value with `?pv=` added to each `/media/…` path of the given (unpublished) files. */
export function signMedia<T>(config: Config, value: T, files: Set<string>): T {
  if (!files.size) return value;
  const json = JSON.stringify(value).replace(MEDIA_PATH, (all, file: string, offset: number, s: string) => (files.has(file) && s[offset + all.length] !== "?" ? `${all}?pv=${previewMediaToken(config, file)}` : all));
  return JSON.parse(json) as T;
}
