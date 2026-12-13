import Image from "next/image";
import { pickL, type LandingPage } from "@arapoush/schema";
import type { Locale } from "@/lib/i18n";
import styles from "./Landing.module.css";

/**
 * Top of a landing page (phase 8): eyebrow, the page's only H1, a lead and an optional picture.
 * The picture is the page's largest content, so it loads with the page.
 */
export default function LandingHero({ hero, locale }: { hero: LandingPage["hero"]; locale: Locale }) {
  const L = (v: Parameters<typeof pickL>[0]) => pickL(v, locale);
  const h = hero ?? {};
  const image = h.image?.src ? h.image : null;
  return (
    <section className={`${styles.hero} ${h.tone === "dark" ? styles.dark : ""}`} aria-labelledby="landing-title" data-image={image ? "" : undefined}>
      <div className={styles.inner}>
        <div className={styles.copy}>
          {L(h.eyebrow) && <p className="eyebrow">{L(h.eyebrow)}</p>}
          <h1 id="landing-title" className={styles.h1}>
            {L(h.heading)}
          </h1>
          {L(h.lead) && <p className={styles.lead}>{L(h.lead)}</p>}
        </div>
        {image && (
          <div className={styles.media}>
            <Image src={image.src} alt={L(image.alt)} width={image.width ?? 1200} height={image.height ?? 900} sizes="(max-width: 900px) 100vw, 50vw" priority />
          </div>
        )}
      </div>
    </section>
  );
}
