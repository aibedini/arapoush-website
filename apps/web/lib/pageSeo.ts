import type { Metadata } from "next";
import { pickLocale } from "@arapoush/schema";
import { entry } from "@/lib/content";
import type { Img } from "@/lib/content/pick";
import { defaultLocale, getDictionary, type Locale } from "@/lib/i18n";
import { languageAlternates, ogBase, pageUrl } from "@/lib/seo";

/**
 * Search and sharing fields each page carries in OPEX (its `meta` group): title and description, plus
 * an optional share image and a noindex switch (packages/schema/scripts/generate.ts → seoMeta).
 */
const SOURCES = {
  tube: ["product.tube.page", "productTube"],
  effervescent: ["product.effervescent.page", "productEff"],
  printing: ["page.printing"],
  about: ["page.about"],
  applications: ["page.applications"],
  contact: ["page.contact"],
  blog: ["page.blog"],
} as const satisfies Record<string, readonly [string] | readonly [string, string]>;

export type SeoPage = keyof typeof SOURCES;

type MetaExtras = { image: Img | null; noindex: boolean };

/** The share image and noindex switch an operator set for a page (none in the snapshot). */
export function pageSeo(page: SeoPage, locale: Locale): MetaExtras {
  const [type, section] = SOURCES[page] as readonly [string, string?];
  const data = entry<Record<string, { meta?: unknown } | unknown>>(type);
  const meta = (section ? (data?.[section] as { meta?: unknown } | undefined)?.meta : (data as { meta?: unknown } | undefined)?.meta) ?? {};
  const m = pickLocale<{ image?: Img | null; noindex?: unknown }>(meta, locale);
  return { image: m.image?.src ? m.image : null, noindex: m.noindex === true };
}

/** Pages an operator hid from search engines: left out of the sitemap and llms.txt as well. */
export const isNoindex = (page: SeoPage) => pageSeo(page, defaultLocale).noindex;

type ShareImage = { url: string; width?: number; height?: number; alt: string };

/**
 * Metadata every content page shares: title, description, self canonical, absolute hreflang with
 * x-default, Open Graph and Twitter with the page's share image, and robots when the page is hidden.
 * Robots is left to the layout otherwise (site-wide indexing switch, draft previews).
 */
export function pageMetadata(o: { page: SeoPage; locale: Locale; path: string; title: string; description: string; image: ShareImage }): Metadata {
  const seo = pageSeo(o.page, o.locale);
  const url = pageUrl(o.locale, o.path);
  const image: ShareImage = seo.image ? { url: seo.image.src, width: seo.image.width || undefined, height: seo.image.height || undefined, alt: seo.image.alt || o.title } : o.image;
  const brand = getDictionary(o.locale).common.brand;
  return {
    title: o.title,
    description: o.description,
    alternates: { canonical: url, languages: languageAlternates(o.path) },
    openGraph: { type: "website", url, title: o.title, description: o.description, ...ogBase(o.locale, brand), images: [image] },
    twitter: { card: "summary_large_image", title: o.title, description: o.description, images: [image.url] },
    ...(seo.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}
