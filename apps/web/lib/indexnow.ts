import { createHash } from "node:crypto";
import { locales } from "./i18n/config.ts";
import { aboutPath, applicationsPath, contactPath, printingPath, productPaths, siteUrl } from "./site.ts";

/**
 * IndexNow (indexnow.org): after a publish, the changed pages are announced to Bing, Yandex, Seznam,
 * Naver and the other participating engines, which crawl them within minutes instead of days. Bing's
 * index also feeds ChatGPT search and Copilot answers. Google does not take part; it reads the sitemap
 * and its lastmod dates.
 *
 * The key is INDEXNOW_KEY, or one derived from OPEX_WEBHOOK_SECRET (a one-way hash, so the published
 * key reveals nothing about the secret). It is served at /indexnow.txt. INDEXNOW=off turns it off.
 */
export function indexNowKey(env: Record<string, string | undefined> = process.env): string | null {
  const own = env.INDEXNOW_KEY?.trim();
  if (own) return /^[A-Za-z0-9-]{8,128}$/.test(own) ? own : null;
  const secret = env.OPEX_WEBHOOK_SECRET;
  return secret ? createHash("sha256").update(`indexnow:${secret}`).digest("hex").slice(0, 32) : null;
}

/** Only a real public origin: never localhost or the temporary sslip.io / nip.io addresses. */
export function indexNowHost(origin = siteUrl): string | null {
  try {
    const u = new URL(origin);
    if (u.protocol !== "https:" || u.port || /^(localhost|127\.|\[::1\])/.test(u.hostname) || /\.(sslip|nip)\.io$/.test(u.hostname)) return null;
    return u.hostname;
  } catch {
    return null;
  }
}

/** Content types that belong to one page; anything else (global.site, forms, a full refresh) touches every page. */
const PAGE_OF: [prefix: string, path: string][] = [
  ["product.tube.", productPaths.tube],
  ["product.effervescent.", productPaths.effervescent],
  ["page.home.", ""],
  ["page.printing", printingPath],
  ["page.about", aboutPath],
  ["page.applications", applicationsPath],
  ["page.contact", contactPath],
];

/** The page URLs a webhook's change affects, or null for "every URL in the sitemap". */
export function changedUrls(data: unknown): string[] | null {
  const entry = data && typeof data === "object" && typeof (data as { entry?: unknown }).entry === "string" ? (data as { entry: string }).entry : null;
  const hit = entry ? PAGE_OF.find(([p]) => entry.startsWith(p)) : undefined;
  if (!hit) return null;
  return locales.map((l) => `${siteUrl}/${l}${hit[1]}`);
}

/** Sends up to 10,000 URLs in one request. Failures are logged, never thrown (the publish already succeeded). */
export async function submitIndexNow(urls: string[], o: { key: string; host: string; fetchImpl?: typeof fetch }): Promise<number | null> {
  const list = [...new Set(urls)].filter((u) => u.startsWith(`https://${o.host}/`)).slice(0, 10_000);
  if (!list.length) return null;
  try {
    const res = await (o.fetchImpl ?? fetch)("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "content-type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: o.host, key: o.key, keyLocation: `https://${o.host}/indexnow.txt`, urlList: list }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status >= 300) console.warn(`[indexnow] ${res.status} for ${list.length} URLs`);
    return res.status;
  } catch (e) {
    console.warn(`[indexnow] not sent: ${(e as Error).message}`);
    return null;
  }
}
