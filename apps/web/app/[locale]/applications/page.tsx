import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import ContactCTA from "@/components/sections/ContactCTA";
import Reveals from "@/components/motion/Reveals";
import TouchFeedback from "@/components/motion/TouchFeedback";
import AppHero from "@/components/applications/AppHero";
import IndustryShowcase from "@/components/applications/IndustryShowcase";
import FinderSection from "@/components/applications/FinderSection";
import Engineering from "@/components/applications/Engineering";
import Projects from "@/components/applications/Projects";
import Quality from "@/components/applications/Quality";
import Faq from "@/components/applications/Faq";
import AppQuote from "@/components/applications/AppQuote";
import { getContactPage, pageForm } from "@/lib/contact";
import type { FinderRefs } from "@/components/applications/SolutionFinder";
import { getTubeProduct } from "@/lib/products";
import { getPrinting } from "@/lib/printing";
import styles from "@/components/applications/Applications.module.css";
import { getDictionary, isLocale, locales } from "@/lib/i18n";
import { applicationsJsonLd, jsonLdHtml } from "@/lib/seo";
import { pageMetadata } from "@/lib/pageSeo";
import { applicationsPath } from "@/lib/site";
import { getApplications, t } from "@/lib/applications";
import { ensureContent } from "@/lib/content";
import { editMode } from "@/lib/content/edit";
import EditScope from "@/components/opex/EditScope";
import PageSections, { closingOn, shown } from "@/components/sections/frame/PageSections";
import { getPageLayout } from "@/lib/pageLayouts";
import { APPLICATIONS_SECTIONS } from "@arapoush/schema";

const PATH = applicationsPath;
type Params = Promise<{ locale: string }>;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const a = getApplications();
  const photo = a.industries.items[0]!.image;
  const image = { url: photo.src, width: photo.width, height: photo.height, alt: t(a.industries.items[0]!.title, locale) };
  return pageMetadata({ page: "applications", locale, path: PATH, title: t(a.meta.title, locale), description: t(a.meta.description, locale), image });
}

/**
 * Applications by industry (replaces the five old industry pages): hero, the industry showcase, the
 * solution finder, tube engineering, sample projects, quality, an industry-aware quote and the FAQ.
 */
export default async function ApplicationsPage({ params }: { params: Params }) {
  await ensureContent();
  const edit = await editMode();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const layout = getPageLayout("applications");
  const a = getApplications();
  // The finder suggests real closures (catalogue names and photos) and print methods (printing page).
  const wanted = new Set(a.finder.contents.flatMap((x) => x.closures));
  const refs: FinderRefs = {
    closures: Object.fromEntries(getTubeProduct().closures.filter((x) => wanted.has(x.id) && x.image).map((x) => [x.id, { name: x.name, image: x.image }])),
    techs: Object.fromEntries(getPrinting().tech.items.map((m) => [m.id, m.name])),
  };

  const form = pageForm(a.quote.form);
  const department = getContactPage().directory.departments.find((d) => d.id === a.quote.department);

  return (
    <>
      <script
        type="application/ld+json"
        // `<` is escaped so content text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(applicationsJsonLd(dict, a, locale, PATH, shown(layout, "faq", locale))) }}
      />
      <Header t={dict} locale={locale} path={PATH} />
      <EditScope on={edit} entry="page.applications" label="صفحهٔ کاربردها">
        <main id="main" className={styles.page}>
          <PageSections layout={layout} defs={APPLICATIONS_SECTIONS} entry="page.applications" edit={edit} t={dict} locale={locale} render={(sec) => {
            switch (sec.type) {
              case "hero": return <AppHero c={a.hero} industries={a.industries.items} locale={locale} />;
              case "industries": return <IndustryShowcase c={a.industries} locale={locale} />;
              case "finder": return <FinderSection c={a.finder} industries={a.industries.items} refs={refs} locale={locale} />;
              case "engineering": return <Engineering c={a.engineering} locale={locale} />;
              case "projects": return <Projects c={a.projects} industries={a.industries.items} locale={locale} />;
              case "quality": return <Quality c={a.quality} locale={locale} />;
              case "quote": return form ? <AppQuote c={a.quote} form={form} forms={dict.forms} department={department} email={dict.site.contact.email} locale={locale} /> : null;
              case "faq": return <Faq c={a.faq} industries={a.industries.items} locale={locale} />;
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
