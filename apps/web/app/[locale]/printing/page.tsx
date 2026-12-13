import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import ContactCTA from "@/components/sections/ContactCTA";
import Reveals from "@/components/motion/Reveals";
import TouchFeedback from "@/components/motion/TouchFeedback";
import Drift from "@/components/motion/Drift";
import PrintHero from "@/components/printing/PrintHero";
import TechExplorer from "@/components/printing/TechExplorer";
import SelectionGuide from "@/components/printing/SelectionGuide";
import SampleCarousel from "@/components/printing/SampleCarousel";
import { Comparison, Downloads, PrintCta } from "@/components/printing/PrintSections";
import styles from "@/components/printing/Printing.module.css";
import { getDictionary, isLocale, locales } from "@/lib/i18n";
import { printingJsonLd, jsonLdHtml } from "@/lib/seo";
import { pageMetadata } from "@/lib/pageSeo";
import { printingPath } from "@/lib/site";
import { getPrinting, t } from "@/lib/printing";
import { ensureContent } from "@/lib/content";
import { editMode } from "@/lib/content/edit";
import EditScope from "@/components/opex/EditScope";
import PageSections, { closingOn } from "@/components/sections/frame/PageSections";
import { getPageLayout } from "@/lib/pageLayouts";
import { PRINTING_SECTIONS } from "@arapoush/schema";

const PATH = printingPath;
type Params = Promise<{ locale: string }>;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const p = getPrinting();
  const gold = getDictionary(locale).media.printing.tubeGold;
  const image = { url: gold.src, width: gold.width, height: gold.height, alt: t(p.hero.tubesAlt, locale) };
  return pageMetadata({ page: "printing", locale, path: PATH, title: t(p.meta.title, locale), description: t(p.meta.description, locale), image });
}

/** Printing technologies: the five methods, a selection guide, samples, resources and a comparison. */
export default async function PrintingPage({ params }: { params: Params }) {
  await ensureContent();
  const edit = await editMode();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const layout = getPageLayout("printing");
  const p = getPrinting();

  return (
    <>
      <script
        type="application/ld+json"
        // `<` is escaped so content text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(printingJsonLd(dict, p, locale, PATH)) }}
      />
      <Header t={dict} locale={locale} path={PATH} />
      <EditScope on={edit} entry="page.printing" label="صفحهٔ چاپ">
      <main id="main" className={styles.page}>
          <PageSections layout={layout} defs={PRINTING_SECTIONS} entry="page.printing" edit={edit} t={dict} locale={locale} render={(sec) => {
            switch (sec.type) {
              case "hero": return <PrintHero c={p.hero} locale={locale} images={dict.media.printing} />;
              case "tech": return <TechExplorer c={p.tech} locale={locale} contact={dict.site.contact} />;
              case "guide": return <SelectionGuide c={p.guide} techs={p.tech.items} locale={locale} images={dict.media.printing} contact={dict.site.contact} />;
              case "samples": return <SampleCarousel c={p.samples} techs={p.tech.items} locale={locale} />;
              case "downloads": return <Downloads c={p.downloads} locale={locale} images={dict.media.printing} contact={dict.site.contact} />;
              case "compare": return <Comparison c={p.compare} techs={p.tech.items} locale={locale} contact={dict.site.contact} />;
              case "cta": return <PrintCta c={p.cta} locale={locale} images={dict.media.printing} contact={dict.site.contact} />;
              default: return null;
            }
          }} />
        </main>
      </EditScope>
      <ContactCTA t={dict} locale={locale} footerOnly={!closingOn(layout)} />
      <Reveals />
      <TouchFeedback />
      <Drift />
    </>
  );
}
