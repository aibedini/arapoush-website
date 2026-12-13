import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LANDING_KEY, LANDING_SECTIONS } from "@arapoush/schema";
import Header from "@/components/layout/Header";
import ContactCTA from "@/components/sections/ContactCTA";
import Reveals from "@/components/motion/Reveals";
import TouchFeedback from "@/components/motion/TouchFeedback";
import EditScope from "@/components/opex/EditScope";
import PageSections, { closingOn } from "@/components/sections/frame/PageSections";
import LandingHero from "@/components/landing/LandingHero";
import styles from "@/components/landing/Landing.module.css";
import { ensureContent } from "@/lib/content";
import { editMode, previewMode } from "@/lib/content/edit";
import { getDictionary, isLocale, localeMeta, locales, type Locale } from "@/lib/i18n";
import { jsonLdHtml, ogBase, orgBase, pageUrl } from "@/lib/seo";
import { siteUrl } from "@/lib/site";
import { findLanding, landingAlternates, landingDescription, landingLayout, landingLocales, landingPath, landingTitle } from "@/lib/landing";

type Params = Promise<{ locale: string; rest: string[] }>;

// Landing pages are made in the console: built on their first visit, cached until the next publish.
export function generateStaticParams() {
  return [];
}

const load = async (locale: string, rest: string[]) => (isLocale(locale) && rest.length === 1 ? findLanding(rest[0]!, locale, await previewMode()) : null);

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale, rest } = await params;
  const p = await load(locale, rest);
  if (!p || !isLocale(locale)) return {};
  const path = landingPath(p.slug);
  const url = pageUrl(locale, path);
  const title = landingTitle(p, locale);
  const description = landingDescription(p, locale);
  const dict = getDictionary(locale);
  const pic = p.image?.src ? p.image : p.hero?.image?.src ? p.hero.image : dict.media.site.og;
  const image = { url: pic.src, width: pic.width || undefined, height: pic.height || undefined, alt: title };
  const others = landingLocales(p).filter((l) => l !== locale);
  return {
    title,
    description,
    alternates: { canonical: url, languages: landingAlternates(p) },
    openGraph: { type: "website", url, title, description, ...ogBase(locale, dict.common.brand), alternateLocale: others.map((l) => localeMeta[l].og), images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
    ...(p.noindex || !p.enabled ? { robots: { index: false, follow: true } } : {}),
  };
}

/**
 * A landing page made in the visual editor (phase 8) at `/<locale>/<slug>`; any other unknown path
 * inside a locale gets the localized 404 (and a real 404 status).
 */
export default async function CatchAll({ params }: { params: Params }) {
  await ensureContent();
  const { locale, rest } = await params;
  const p = await load(locale, rest);
  if (!p || !isLocale(locale)) notFound();
  const edit = await editMode();
  const dict = getDictionary(locale);
  const layout = landingLayout(p);
  const path = landingPath(p.slug);
  const at = `/pages[id=${p.id}]`;
  // The language switch only offers the page's own languages; the others go home.
  const paths = Object.fromEntries(locales.map((l: Locale) => [l, landingLocales(p).includes(l) ? path : ""]));
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(landingJsonLd(dict, locale, path, landingTitle(p, locale), landingDescription(p, locale))) }} />
      <Header t={dict} locale={locale} path={path} paths={paths} />
      <EditScope on={edit} entry={LANDING_KEY} label={`صفحهٔ فرود ${p.slug}`}>
        <main id="main" className={styles.page}>
          <PageSections layout={layout} defs={LANDING_SECTIONS} entry={LANDING_KEY} edit={edit} t={dict} locale={locale} at={`${at}/layout/sections`} render={(sec) =>
            sec.type === "hero" ? (
              <EditScope on={edit} entry={LANDING_KEY} label="بالای صفحه" base={`${at}/hero`}>
                <LandingHero hero={p.hero} locale={locale} />
              </EditScope>
            ) : null
          } />
        </main>
      </EditScope>
      <ContactCTA t={dict} locale={locale} footerOnly={!closingOn(layout)} />
      <Reveals />
      <TouchFeedback />
    </>
  );
}

function landingJsonLd(t: ReturnType<typeof getDictionary>, locale: Locale, path: string, name: string, description: string) {
  const url = pageUrl(locale, path);
  return {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "WebPage", "@id": `${url}#page`, url, name, description, inLanguage: localeMeta[locale].intl, isPartOf: { "@id": `${siteUrl}/#website` }, publisher: { "@id": `${siteUrl}/#organization` } },
      orgBase(t),
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: t.common.brand, item: pageUrl(locale) },
          { "@type": "ListItem", position: 2, name, item: url },
        ],
      },
    ],
  };
}
