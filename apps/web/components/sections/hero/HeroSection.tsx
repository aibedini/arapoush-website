import type { SectionProps } from "@/lib/sections";
import Hero from "../Hero";
import styles from "../Hero.module.css";
import { sliderCss } from "./sliderCss";
import { pageForms } from "@/lib/content/forms";

/** The hero slider. Its per-slide CSS is generated here on the server, so the CSS builder never ships to the browser. */
export default function HeroSection(props: SectionProps) {
  const { slides } = props.t.media.slider;
  if (!slides.length) return null;
  // Forms with their own page: a button that opens one links there when JavaScript is off.
  const formPages = pageForms().map((f) => f.slug);
  return <Hero {...props} css={sliderCss(slides, props.t.media.fonts, styles.hero!)} formPages={formPages} />;
}
