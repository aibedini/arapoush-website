import type { Metadata, Viewport } from "next";
import { helvetica, inter, jetbrains, vazirmatn } from "../fonts";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { getDictionary, isLocale, localeMeta, locales } from "@/lib/i18n";
import { languageAlternates, pageUrl } from "@/lib/seo";
import { buttonCss, fontCss, TEXT_STYLE_RUNNER, textStyleData, textStylePlan } from "@arapoush/schema";
import { getButtons, getFonts } from "@/lib/content/slider";
import { siteUrl } from "@/lib/site";
import "../globals.css";
import { ensureContent, entryOrSnapshot } from "@/lib/content";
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
  // Text styles (visual editor → any text's font, size, weight, colour): one rule per styled text and
  // a small inline script that finds those texts on the page. Nothing at all when none are set.
  const rawStyles = entryOrSnapshot<{ textStyles?: unknown }>("global.site")?.textStyles;
  const textStyles = textStylePlan(rawStyles, locale, (k) => entryOrSnapshot(k), fonts);
  const anyTextStyles = Array.isArray(rawStyles) && rawStyles.length > 0;
  const siteRules = fontRules + buttonCss(getButtons()) + textStyles.css;
  // Every "request a quote" link opens this form in a dialog (components/forms/InquiryLauncher).
  const inquiry = pageForm("request");

  return (
    <html
      lang={locale}
      dir={localeMeta[locale].dir}
      className={`${helvetica.variable} ${vazirmatn.variable} ${inter.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Marks JS availability before first paint so the loader only shows when it can finish. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `document.documentElement.classList.add('js');try{if(sessionStorage.getItem('arapoush:intro-seen')||matchMedia('(prefers-reduced-motion: reduce)').matches)document.documentElement.classList.add('no-loader')}catch(e){}`,
          }}
        />
      </head>
      <body>
        {siteRules && <style dangerouslySetInnerHTML={{ __html: siteRules }} />}
        <a className="skip-link" href="#main">
          {t.common.skip}
        </a>
        {children}
        {anyTextStyles && (
          <>
            <script type="application/json" id="opex-ts" dangerouslySetInnerHTML={{ __html: textStyleData(textStyles.targets) }} />
            <script dangerouslySetInnerHTML={{ __html: TEXT_STYLE_RUNNER }} />
          </>
        )}
        {inquiry && <InquiryLauncher form={inquiry} t={t.forms} locale={locale} email={t.site.contact.email} />}
        {!edit && hasAnalytics(settings.analytics) && <Analytics a={settings.analytics} locale={locale} />}
        {edit && <EditBridgeLoader consoleOrigin={process.env.OPEX_CONSOLE_ORIGIN ?? ""} />}
      </body>
    </html>
  );
}
