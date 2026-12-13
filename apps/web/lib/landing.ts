import { LANDING_KEY, LANDING_SECTIONS, landingLive, landingsOf, pickL, type LandingPage } from "@arapoush/schema";
import { entry } from "@/lib/content";
import { defaultLocale, locales, type Locale } from "@/lib/i18n";
import { normalizeLayout } from "@/lib/configurator/layout";
import type { PageSection } from "@/lib/pageLayouts";
import { siteUrl } from "@/lib/site";

const pageUrl = (l: Locale, path: string) => `${siteUrl}/${l}${path}`;

/**
 * Landing pages operators make in the visual editor (phase 8, OPEX `page.landings`). Each lives at
 * `/<locale>/<slug>` in the languages it allows, served by app/[locale]/[...rest].
 */
export const landingPath = (slug: string) => `/${slug}`;

export const landingPages = (): LandingPage[] => landingsOf(entry(LANDING_KEY));

/**
 * The live page at this address in this language (unpublished, other-language or unknown: null).
 * `preview`: an OPEX preview link also shows pages that are not published yet.
 */
export const findLanding = (slug: string, locale: Locale, preview = false) =>
  landingPages().find((p) => p.slug === slug && landingLive(preview ? { ...p, enabled: true } : p, locale)) ?? null;

/** The languages a page is live in. */
export const landingLocales = (p: LandingPage): Locale[] => locales.filter((l) => landingLive(p, l));

/** hreflang for a page: only its own languages; x-default is Persian when it has it. */
export function landingAlternates(p: LandingPage) {
  const ls = landingLocales(p);
  const path = landingPath(p.slug);
  const def = ls.includes(defaultLocale) ? defaultLocale : ls[0];
  return { ...Object.fromEntries(ls.map((l) => [l, pageUrl(l, path)])), ...(def ? { "x-default": pageUrl(def, path) } : {}) };
}

/** Section order of a page; the hero always stays. */
export const landingLayout = (p: LandingPage): PageSection[] => normalizeLayout(p.layout?.sections ?? [], LANDING_SECTIONS, { id: "hero", type: "hero", enabled: true }, 0);

/** A page's text in a language with the page's own fallbacks. */
export const lt = (v: Partial<Record<string, string>> | undefined, l: Locale) => pickL(v, l);

/** Title and description for search: the search fields, else the hero. */
export const landingTitle = (p: LandingPage, l: Locale) => lt(p.title, l) || lt(p.hero?.heading, l) || p.slug;
export const landingDescription = (p: LandingPage, l: Locale) => lt(p.description, l) || lt(p.hero?.lead, l);
