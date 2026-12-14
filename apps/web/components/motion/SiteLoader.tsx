import type { LoaderSettings } from "@arapoush/schema";
import type { Dictionary } from "@/lib/i18n";
import LogoLoader from "./LogoLoader";
import MinimalLoader from "./MinimalLoader";
import PageLoader from "./PageLoader";

/**
 * The first-visit loading screen chosen in the console (OPEX → لودینگ سایت). Only the chosen model's
 * code reaches the browser. With "none" nothing renders and the hero starts at once.
 */
export default function SiteLoader({ loader, t, slogan }: { loader: Required<LoaderSettings>; t: Dictionary; slogan: string }) {
  if (loader.style === "logo") return <LogoLoader light={t.media.site.logoWhite} ink={t.media.site.logo} />;
  if (loader.style === "minimal") return <MinimalLoader />;
  if (loader.style === "extrusion") return <PageLoader logo={t.media.site.logoWhite} slogan={slogan} />;
  return null;
}

/**
 * Inline head script (runs before first paint): marks JS, and decides whether this visit shows the
 * loader. No loader when this session already saw it, with reduced motion, in the visual editor, or
 * on an inner page when the loader is for the home page only. `?loader` in the address forces it
 * (to preview). With the logo model, `loader-logo` hides the header logo until the flying copy lands.
 */
export function loaderScript(loader: Required<LoaderSettings>, edit: boolean) {
  const style = edit ? "none" : loader.style;
  return (
    `(function(){var h=document.documentElement;h.classList.add('js');try{` +
    `var s=${JSON.stringify(style)},home=${loader.scope === "home"},l=location,force=/[?&]loader\\b/.test(l.search);` +
    `var off=s==='none'||(home&&!/^\\/(fa|en|tr)?\\/?$/.test(l.pathname))||matchMedia('(prefers-reduced-motion: reduce)').matches||(!force&&sessionStorage.getItem('arapoush:intro-seen'));` +
    `if(off)h.classList.add('no-loader');else if(s==='logo')h.classList.add('loader-logo')` +
    `}catch(e){}})()`
  );
}
