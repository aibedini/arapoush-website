import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify, type KeyObject } from "node:crypto";
import type { Config } from "../config.ts";
import type { Q } from "../db/index.ts";
import { PERMISSIONS } from "./permissions.ts";

/**
 * Modules (licensing). OPEX is sold as modules: a customer has the modules its licence names and no
 * others. A module sits above roles: an operator's permissions only count inside licensed modules, and
 * every console route also needs the modules it belongs to (403 MODULE_NOT_LICENSED). A licence is a
 * token the vendor issues (`cli license:issue`) and installs on the server (`cli license:install`);
 * no console route can change it, so a customer's super admin cannot switch on a module.
 *
 * With OPEX_LICENSE_PUBLIC_KEY set, the token must carry the vendor's Ed25519 signature; a missing,
 * forged, or other-domain licence leaves only the core module. Without the key, an installed token
 * is read unsigned, and an install with no licence at all runs every module (installs from before
 * licensing keep working).
 */
export type ModuleDef = { key: string; label: { en: string; fa: string }; requires: string[] };

const M = (key: string, en: string, fa: string, requires: string[] = []): ModuleDef => ({ key, label: { en, fa }, requires });

export const MODULES: ModuleDef[] = [
  M("core", "OPEX core (content, media, users and roles, audit, settings, backups)", "هستهٔ OPEX (محتوا، رسانه، کاربران و نقش‌ها، گزارش رویدادها، تنظیمات، پشتیبان‌گیری)"),
  M("website", "Three-language company website", "سایت شرکتی سه‌زبانه"),
  M("visual_editor", "Visual editor and page builder", "ویرایشگر بصری و صفحه‌ساز", ["website"]),
  M("slider", "Slider builder and fonts", "اسلایدساز و فونت‌ها", ["website"]),
  M("ai_translate", "AI translation", "ترجمهٔ هوش مصنوعی"),
  M("blog", "OPEX magazine (blog)", "مجلهٔ OPEX (بلاگ)"),
  M("blog_ai", "Magazine AI tools", "ابزارهای هوش مصنوعی مجله", ["blog"]),
  M("forms", "Form builder and quote requests", "فرم‌ساز و استعلام قیمت"),
  M("helpdesk", "Tickets and notifications", "تیکت و اعلان", ["forms"]),
  M("studio_3d", "3D studio", "استودیوی سه‌بعدی"),
  M("tube", "Tube page and configurator", "صفحهٔ تیوب و پیکربندی‌کننده", ["studio_3d"]),
  M("effervescent", "Effervescent tube page", "صفحهٔ قرص جوشان", ["studio_3d"]),
  M("renderer", "Render server", "سرور رندر", ["studio_3d"]),
  M("seo", "SEO and AI-indexing engine", "موتور سئو و هوش مصنوعی", ["website"]),
  M("partners", "Partners and API (AraCMS)", "شرکا و API (آراسی‌ام‌اس)"),
];
export const MODULE_KEYS = new Set(MODULES.map((m) => m.key));

/** Permission group → module. Every permission belongs to exactly one module (permissions.test.ts). */
const GROUP_MODULE: Record<string, string> = {
  dashboard: "core",
  content: "core",
  media: "core",
  audit: "core",
  users: "core",
  settings: "core",
  backup: "core",
  forms: "forms",
  helpdesk: "helpdesk",
  requests: "partners",
  partners: "partners",
  seo: "seo",
  blog: "blog",
};
/** Permissions whose module differs from their group's. */
const PERMISSION_OVERRIDES: Record<string, string> = {
  "catalogue.read": "studio_3d",
  "catalogue.write": "studio_3d",
  "catalogue.approve": "studio_3d",
  "catalogue.import": "tube",
  "render.read": "renderer",
  "render.run": "renderer",
};
export const moduleOfPermission = (perm: string): string | undefined => {
  if (PERMISSION_OVERRIDES[perm]) return PERMISSION_OVERRIDES[perm];
  const def = PERMISSIONS.find((p) => p.key === perm);
  return def ? GROUP_MODULE[def.group] : undefined;
};

/** Console routes that need a module besides their permission's (prefix of the Fastify path). */
const ROUTE_MODULES: [string, string][] = [
  ["/v1/manage/translate", "ai_translate"],
  ["/v1/manage/blog/posts/:id/translate", "ai_translate"],
  ["/v1/manage/blog/ai/", "blog_ai"],
];
/** Content entries that belong to a module (`/v1/manage/entries/:type…`). */
export function moduleOfEntry(type: string): string | undefined {
  if (type === "product.effervescent.page" || type.startsWith("product.effervescent.")) return "effervescent";
  if (type.startsWith("product.tube.")) return "tube";
  if (type === "product.parts") return "studio_3d";
  if (type === "page.blog" || type.startsWith("blog.")) return "blog";
  return undefined;
}

/** The modules a console request needs: its permission's, its path's and its entry's. */
export function modulesForRoute(url: string, perm: string | undefined, params: unknown): string[] {
  const out = new Set<string>();
  const pm = perm ? moduleOfPermission(perm) : undefined;
  if (pm) out.add(pm);
  for (const [prefix, m] of ROUTE_MODULES) if (url.startsWith(prefix)) out.add(m);
  const type = (params as { type?: unknown } | undefined)?.type;
  if (typeof type === "string" && url.includes("/entries/:type")) {
    const em = moduleOfEntry(type);
    if (em) out.add(em);
  }
  return [...out];
}

/** Public routes that belong to a module: without it they answer as if they did not exist (partners: 403). */
const PUBLIC_MODULES: [string, string][] = [
  ["/v1/delivery/blog/", "blog"],
  ["/v1/delivery/forms/", "forms"],
  ["/v1/partner/", "partners"],
  ["/oauth/", "partners"],
  ["/v1/render/", "renderer"],
];
export const publicModuleOf = (path: string): string | undefined => PUBLIC_MODULES.find(([p]) => path.startsWith(p))?.[1];

// ── Licence tokens ──

export type LicensePayload = {
  v: 1;
  /** Who bought it (shown in the console). */
  licensee: string;
  tenant: string;
  /** Host names the licence is valid on (the website's host); empty = any. */
  domains: string[];
  modules: string[];
  issuedAt: string;
  /** null = no end. After it the console is read-only until a new licence is installed. */
  expiresAt: string | null;
};

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function keyFrom(text: string, kind: "public" | "private"): KeyObject {
  const t = text.trim();
  if (t.startsWith("-----")) return kind === "public" ? createPublicKey(t) : createPrivateKey(t);
  const der = Buffer.from(t, "base64");
  return kind === "public" ? createPublicKey({ key: der, format: "der", type: "spki" }) : createPrivateKey({ key: der, format: "der", type: "pkcs8" });
}

/** A new vendor key pair (base64 DER): the public key goes in OPEX_LICENSE_PUBLIC_KEY, the private key stays with the vendor. */
export function generateLicenseKeys() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64"),
    privateKey: privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"),
  };
}

/** A licence token: payload.signature (base64url). Unsigned tokens (no private key) end in a dot. */
export function issueLicense(payload: LicensePayload, privateKey?: string): string {
  const body = b64u(JSON.stringify(payload));
  if (!privateKey) return `${body}.`;
  return `${body}.${b64u(sign(null, Buffer.from(body), keyFrom(privateKey, "private")))}`;
}

export type LicenseCheck = { ok: true; payload: LicensePayload } | { ok: false; reason: string };

/** Reads a token; with a public key, the signature must match it. */
export function readLicense(token: string, publicKey: string | undefined, o: { tenant: string; host: string }): LicenseCheck {
  const [body, sig, ...rest] = token.trim().split(".");
  if (!body || sig === undefined || rest.length) return { ok: false, reason: "malformed" };
  if (publicKey) {
    if (!sig) return { ok: false, reason: "unsigned" };
    let good = false;
    try {
      good = verify(null, Buffer.from(body), keyFrom(publicKey, "public"), Buffer.from(sig, "base64url"));
    } catch {
      good = false;
    }
    if (!good) return { ok: false, reason: "bad_signature" };
  }
  let p: LicensePayload;
  try {
    p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as LicensePayload;
  } catch {
    return { ok: false, reason: "malformed" };
  }
  if (p?.v !== 1 || !Array.isArray(p.modules) || typeof p.licensee !== "string") return { ok: false, reason: "malformed" };
  if (p.tenant !== o.tenant) return { ok: false, reason: "other_tenant" };
  if (Array.isArray(p.domains) && p.domains.length && !p.domains.some((d) => d === o.host || o.host.endsWith(`.${d}`))) return { ok: false, reason: "other_domain" };
  return { ok: true, payload: p };
}

// ── What this install may use ──

export type Entitlements = {
  /** unlicensed: no licence and no key (every module); licensed: a valid licence; invalid: a licence was needed or installed but does not hold (core only). */
  mode: "unlicensed" | "licensed" | "invalid";
  modules: Set<string>;
  licensee: string | null;
  expiresAt: string | null;
  expired: boolean;
  reason: string | null;
};

/** Adds the modules a module needs (a tube page needs the 3D studio). */
export function withRequirements(keys: Iterable<string>): Set<string> {
  const out = new Set<string>(["core"]);
  const add = (k: string) => {
    const m = MODULES.find((x) => x.key === k);
    if (!m || out.has(k)) return;
    out.add(k);
    m.requires.forEach(add);
  };
  for (const k of keys) add(k);
  return out;
}

/** Per database (tests open many) and tenant; re-read every 30 seconds. */
let cache = new WeakMap<Q, Map<string, { at: number; value: Entitlements }>>();
const TTL = 30_000;

/** Forgets the cached licences (after an install; other processes pick it up within 30 seconds). */
export const forgetEntitlements = () => {
  cache = new WeakMap();
};

export async function entitlements(q: Q, config: Pick<Config, "TENANT" | "SITE_URL" | "OPEX_LICENSE_PUBLIC_KEY">, now = Date.now()): Promise<Entitlements> {
  const mine = cache.get(q) ?? new Map<string, { at: number; value: Entitlements }>();
  cache.set(q, mine);
  const hit = mine.get(config.TENANT);
  if (hit && now - hit.at < TTL) return hit.value;
  const [row] = await q<{ token: string }>(`SELECT token FROM licenses WHERE tenant_id = $1`, [config.TENANT]);
  const key = config.OPEX_LICENSE_PUBLIC_KEY?.trim() || undefined;
  let value: Entitlements;
  if (!row) {
    value = key
      ? { mode: "invalid", modules: new Set(["core"]), licensee: null, expiresAt: null, expired: false, reason: "missing" }
      : { mode: "unlicensed", modules: new Set(MODULE_KEYS), licensee: null, expiresAt: null, expired: false, reason: null };
  } else {
    const r = readLicense(row.token, key, { tenant: config.TENANT, host: new URL(config.SITE_URL).hostname });
    if (!r.ok) value = { mode: "invalid", modules: new Set(["core"]), licensee: null, expiresAt: null, expired: false, reason: r.reason };
    else {
      const p = r.payload;
      value = {
        mode: "licensed",
        modules: withRequirements(p.modules.filter((m) => MODULE_KEYS.has(m))),
        licensee: p.licensee,
        expiresAt: p.expiresAt,
        expired: !!p.expiresAt && Date.parse(p.expiresAt) <= now,
        reason: null,
      };
    }
  }
  mine.set(config.TENANT, { at: now, value });
  return value;
}

/** Keeps only the permissions of licensed modules. */
export function licensedPermissions(perms: Set<string>, ent: Entitlements): Set<string> {
  return new Set([...perms].filter((p) => ent.modules.has(moduleOfPermission(p) ?? "core")));
}

/** Throws-free check for public routes (blog delivery, form submissions, partner API). */
export const hasModule = (ent: Entitlements, key: string) => ent.modules.has(key);

/** For the console: the catalogue with what this install has. */
export function licenseView(ent: Entitlements) {
  return {
    mode: ent.mode,
    licensee: ent.licensee,
    expiresAt: ent.expiresAt,
    expired: ent.expired,
    reason: ent.reason,
    modules: MODULES.map((m) => ({ key: m.key, label: m.label, requires: m.requires, licensed: ent.modules.has(m.key) })),
  };
}
