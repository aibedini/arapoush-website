import type { Metadata, Viewport } from "next";
import { helvetica, inter, jetbrains, vazirmatn } from "../fonts";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { getDictionary, isLocale, localeMeta, locales } from "@/lib/i18n";
import { languageAlternates, pageUrl } from "@/lib/seo";
import { buttonCss, fontCss } from "@arapoush/schema";
import { getButtons, getFonts, getLoader } from "@/lib/content/slider";
import SiteLoader, { loaderScript } from "@/components/motion/SiteLoader";
import { getAbout, t as pt } from "@/lib/about";
import { siteUrl } from "@/lib/site";
import "../globals.css";
import { ensureContent } from "@/lib/content";
import { editMode } from "@/lib/content/edit";
import EditBridgeLoader from "@/components/opex/EditBridgeLoader";
import InquiryLauncher from "@/components/forms/InquiryLauncher";
import { pageForm } from "@/lib/contact";
import Analytics from "@/components/analytics/Analytics";
import { hasAnalytics, siteSettings } from "@/lib/settings";



type Params = Promise<{ locale: string }>;

// Safety net for a missed publish webhook: pages built from the snapshot (the image build cannot reach
// OPEX) would otherwise stay static until the next deploy.
export const revalidate = 3600;

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const t = getDictionary(locale);
  const url = pageUrl(locale);
  const og = t.media.site.og;
  const image = { url: og.src, width: og.width, height: og.height, alt: t.common.brand };
  const settings = siteSettings();
  const v = settings.analytics.verification;
  return {
    metadataBase: new URL(siteUrl),
    title: t.meta.title,
    description: t.meta.description,
    applicationName: t.common.brand,
    alternates: { canonical: url, languages: languageAlternates() },
    openGraph: {
      type: "website",
      url,
      siteName: t.common.brand,
      title: t.meta.title,
      description: t.meta.description,
      locale: localeMeta[locale].og,
      alternateLocale: locales.filter((l) => l !== locale).map((l) => localeMeta[l].og),
      images: [image],
    },
    twitter: { card: "summary_large_image", title: t.meta.title, description: t.meta.description, images: [image.url] },
    // Draft previews from the OPEX console are never indexed; nor is anything while Settings → SEO
    // has indexing off (staging).
    robots: (await draftMode()).isEnabled || !settings.indexing ? { index: false, follow: false } : { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    formatDetection: { telephone: false, email: false, address: false },
    // Search console ownership (Settings → Analytics).
    verification: { google: v.google ?? undefined, yandex: v.yandex ?? undefined, other: v.bing ? { "msvalidate.01": v.bing } : undefined },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#ffffff",
};

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Params }) {
  await ensureContent();
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const edit = await editMode();
  const settings = siteSettings();
  // Uploaded fonts (OPEX → Site → Fonts): browsers only download a face that text on the page uses.
  const fonts = getFonts();
  const fontRules = fontCss(fonts, locale, (fonts?.families ?? []).map((f) => f.key));
  // Button colours (OPEX → visual editor → button colours): custom properties that globals.css reads.
  const siteRules = fontRules + buttonCss(getButtons());
  // Every "request a quote" link opens this form in a dialog (components/forms/InquiryLauncher).
  const inquiry = pageForm("request");
  // First-visit loading screen (OPEX → لودینگ سایت). For the home page only, the home page renders it.
  const loader = getLoader();

  return (
    <html
      lang={locale}
      dir={localeMeta[locale].dir}
      className={`${helvetica.variable} ${vazirmatn.variable} ${inter.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Marks JS availability before first paint, and whether this visit shows the loader. */}
        <script dangerouslySetInnerHTML={{ __html: loaderScript(loader, edit) }} />
      </head>
      <body>
        {siteRules && <style dangerouslySetInnerHTML={{ __html: siteRules }} />}
        <a className="skip-link" href="#main">
          {t.common.skip}
        </a>
        {loader.scope === "all" && !edit && <SiteLoader loader={loader} t={t} slogan={pt(getAbout().hero.slogan, locale)} />}
        {children}
        {inquiry && <InquiryLauncher form={inquiry} t={t.forms} locale={locale} email={t.site.contact.email} />}
        {!edit && hasAnalytics(settings.analytics) && <Analytics a={settings.analytics} locale={locale} />}
        {edit && <EditBridgeLoader consoleOrigin={process.env.OPEX_CONSOLE_ORIGIN ?? ""} />}
      </body>
    </html>
  );
}
