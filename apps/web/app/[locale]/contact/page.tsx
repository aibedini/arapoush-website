import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Header from "@/components/layout/Header";
import ContactCTA from "@/components/sections/ContactCTA";
import Reveals from "@/components/motion/Reveals";
import TouchFeedback from "@/components/motion/TouchFeedback";
import EditScope from "@/components/opex/EditScope";
import PageSections, { closingOn, shown } from "@/components/sections/frame/PageSections";
import { getPageLayout } from "@/lib/pageLayouts";
import { CONTACT_SECTIONS } from "@arapoush/schema";
import ContactHero from "@/components/contact/ContactHero";
import Directory from "@/components/contact/Directory";
import Locations from "@/components/contact/Locations";
import Faq from "@/components/contact/Faq";
import { Careers, Feedback, RequestSection } from "@/components/contact/ContactForms";
import printStyles from "@/components/printing/Printing.module.css";
import styles from "@/components/contact/Contact.module.css";
import { getDictionary, isLocale, locales } from "@/lib/i18n";
import { contactJsonLd, jsonLdHtml } from "@/lib/seo";
import { pageMetadata } from "@/lib/pageSeo";
import { contactPath } from "@/lib/site";
import { getContactPage, pageForm, t } from "@/lib/contact";
import type { PublicForm } from "@/lib/forms";
import { ensureContent } from "@/lib/content";
import { editMode } from "@/lib/content/edit";

const PATH = contactPath;
type Params = Promise<{ locale: string }>;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const c = getContactPage();
  const hero = getDictionary(locale).media.contact.hero;
  const image = { url: hero.src, width: hero.width, height: hero.height, alt: t(c.hero.imageAlt, locale) };
  return pageMetadata({ page: "contact", locale, path: PATH, title: t(c.meta.title, locale), description: t(c.meta.description, locale), image });
}

/**
 * Contact: one page for what arapoush.com spread over eight (contact, sales, laboratory, quality
 * control, careers, FAQ, suggestions, complaints). Every section reads `page.contact`; forms are
 * the OPEX forms of the same names, so each submission becomes a helpdesk ticket.
 */
export default async function ContactPage({ params }: { params: Params }) {
  await ensureContent();
  const edit = await editMode();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const dict = getDictionary(locale);
  const c = getContactPage();
  const layout = getPageLayout("contact");
  const page = `/${locale}${PATH}`;
  const formProps = { locale, page, forms: dict.forms };
  const feedbackForms = c.feedback.tabs.map((x) => pageForm(x.form)).filter((f): f is PublicForm => !!f);

  return (
    <>
      <script
        type="application/ld+json"
        // `<` is escaped so content text can never close the script tag.
        dangerouslySetInnerHTML={{ __html: jsonLdHtml(contactJsonLd(dict, c, locale, PATH, shown(layout, "faq", locale))) }}
      />
      <Header t={dict} locale={locale} path={PATH} />
      <EditScope on={edit} entry="page.contact" label="صفحهٔ تماس">
        <main id="main" className={`${printStyles.page} ${styles.page}`}>
          <PageSections layout={layout} defs={CONTACT_SECTIONS} entry="page.contact" edit={edit} t={dict} locale={locale} render={(sec) => {
            switch (sec.type) {
              case "hero": return <ContactHero c={c.hero} locale={locale} image={dict.media.contact.hero} />;
              case "directory": return <Directory c={c.directory} locale={locale} />;
              case "locations": return <Locations c={c.locations} locale={locale} images={dict.media.contact.places} />;
              case "request": return <RequestSection c={c.request} form={pageForm("request")} phone={c.hero.phone} phoneLabel={t(c.hero.secondary, locale)} {...formProps} />;
              case "careers": return <Careers c={c.careers} form={pageForm("careers")} {...formProps} />;
              case "feedback": return <Feedback c={c.feedback} list={feedbackForms} {...formProps} />;
              case "faq": return <Faq c={c.faq} locale={locale} />;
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
