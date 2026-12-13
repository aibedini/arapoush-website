import { loaderOf, type LoaderSettings, ctaButtonsOf, pickLocale, slideLive, sliderOf, SLIDER_DEFAULTS, type ButtonSettings, type FontSettings, type Slide, type SliderSettings } from "@arapoush/schema";
import type { Locale } from "@/lib/i18n/config";
import { entryOrSnapshot } from "./index";

/**
 * The home slider for one locale: stored slides (slider builder) or, for entries made before it,
 * the designed slides read into the same model. Localized texts are already picked (strings), and
 * the right-to-left background replaces the desktop one in Persian.
 */
export type HeroSlider = { settings: Required<SliderSettings>; slides: Slide[] };

export function getSlider(locale: Locale): HeroSlider {
  const stored = sliderOf(entryOrSnapshot<Parameters<typeof sliderOf>[0]>("page.home.hero"));
  // Slides saved before buttons were editable get their default buttons here, so their texts are localized too.
  const raw = { ...stored, slides: (stored.slides ?? []).map((s) => ({ ...s, ctas: { ...(s.ctas ?? {}), buttons: ctaButtonsOf(s.ctas) } })) };
  const picked = pickLocale<typeof raw>(raw, locale);
  const slides = (picked.slides ?? [])
    // Hidden, outside its schedule, or not for this language (phase 6). The page is rebuilt at least hourly.
    .filter((s) => slideLive(s, locale))
    .map((s) => (locale === "fa" && s.background?.imageRtl ? { ...s, background: { ...s.background, image: s.background.imageRtl } } : s));
  return { settings: { ...SLIDER_DEFAULTS, ...stripEmpty(picked.settings ?? {}) }, slides };
}

/** Uploaded fonts and the per-language / per-section choices (`global.site` → `fonts`). */
export function getFonts(): FontSettings | undefined {
  return entryOrSnapshot<{ fonts?: FontSettings }>("global.site")?.fonts;
}

/** Site-wide button colours set in the console (`global.site` → `buttons`). */
export function getButtons(): ButtonSettings | undefined {
  return entryOrSnapshot<{ buttons?: ButtonSettings }>("global.site")?.buttons;
}

const stripEmpty = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<T>;

/** The first-visit loading screen chosen in the console (`global.site` → `loader`). */
export function getLoader(): Required<LoaderSettings> {
  return loaderOf(entryOrSnapshot<{ loader?: LoaderSettings }>("global.site")?.loader);
}
