import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import ContactCTA from "@/components/sections/ContactCTA";
import Reveals from "@/components/motion/Reveals";
import TouchFeedback from "@/components/motion/TouchFeedback";
import AboutHero from "@/components/about/AboutHero";
import AboutStory from "@/components/about/AboutStory";
import FactoryGallery from "@/components/about/FactoryGallery";
import Honours from "@/components/about/Honours";
import styles from "@/components/printing/Printing.module.css";
import { getDictionary, isLocale, locales } from "@/lib/i18n";
import { aboutJsonLd, jsonLdHtml } from "@/lib/seo";
import { pageMetadata } from "@/lib/pageSeo";
import { aboutPath } from "@/lib/site";
import { getAbout, t } from "@/lib/about";
import { ensureContent } from "@/lib/content";
import { editMode } from "@/lib/content/edit";
import EditScope from "@/components/opex/EditScope";
import PageSections, { closingOn } from "@/components/sections/frame/PageSections";
import { getPageLayout } from "@/lib/pageLayouts";
import { ABOUT_SECTIONS } from "@arapoush/schema";

const PATH = aboutPath;
type Params = Promise<{ locale: string }>;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const a = getAbout();
  const photo = a.gallery.items[0]?.image ?? getDictionary(locale).media.about.poster;
  const image = { url: photo.src, width: photo.width, height: photo.height, alt: t(a.gallery.items[0]?.caption ?? a.hero.videoAlt, locale) };
  return pageMetadata({ page: "about", locale, path: PATH, title: t(a.meta.title, locale), description: t(a.meta.description, locale), image });
}

/** About Arapoush: the factory film, the story from 2004 to today, the factory, honours and certificates. */
export default async function AboutPage({ params }: { params: Params }) {
  await ensureContent();
  const edit = await editMode();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const layout = getPageLayout("about");
  const a = getAbout();

  return (
    <>
      <script
        type="application/ld+json"
        // `<` is escaped so content text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(aboutJsonLd(dict, a, locale, PATH)) }}
      />
      <Header t={dict} locale={locale} path={PATH} />
      <EditScope on={edit} entry="page.about" label="صفحهٔ درباره آراپوش">
        <main id="main" className={styles.page}>
          <PageSections layout={layout} defs={ABOUT_SECTIONS} entry="page.about" edit={edit} t={dict} locale={locale} render={(sec) => {
            switch (sec.type) {
              case "hero": return <AboutHero c={a.hero} locale={locale} poster={dict.media.about.poster} />;
              case "story": return <AboutStory c={a.story} locale={locale} />;
              case "gallery": return <FactoryGallery c={a.gallery} locale={locale} />;
              case "honours": return <Honours c={a.honours} locale={locale} />;
              default: return null;
            }
          }} />
        </main>
      </EditScope>
      <ContactCTA t={dict} locale={locale} footerOnly={!closingOn(layout)} />
      <Reveals />
      <TouchFeedback />
    </>
  );
}
