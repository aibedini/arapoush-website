"use client";

import Image from "next/image";
import { useRef, useState } from "react";
import { gsap, ease, prefersReducedMotion } from "@/lib/animations/motion";
import { useIsoLayoutEffect } from "@/lib/animations/useIsoLayoutEffect";
import { SlidingNumber } from "@animate-ui/react/primitives/texts/sliding-number";
import { Magnetic } from "@animate-ui/react/primitives/effects/magnetic";
import type { SectionProps } from "@/lib/sections";
import { ChevronLeftBold, ChevronRightBold } from "@/components/ui/icons";
import styles from "./TrustedPartners.module.css";

/** Design column widths, by position; figures and labels come from t.partners.stats (editable in OPEX). */
const widths = [171, 195, 164, 176];
/** Figures of entries saved before the figures became content. */
const fallback = [
  { value: 20, suffix: "+" },
  { value: 500, suffix: "+" },
  { value: 2, suffix: "B+" },
  { value: 99, suffix: "%" },
];

/** Logos (from content) are fitted into the design's 190 × 97 slot. */
const fit = (img: { width: number; height: number }) => {
  const k = Math.min(190 / img.width, 97 / img.height, 1);
  return { w: Math.round(img.width * k), h: Math.round(img.height * k) };
};

export default function TrustedPartners({ t }: SectionProps) {
  const p = t.partners;
  // The track needs more logos than fit on screen: the list plus the first two again, mirrored.
  const list = t.media.partners.logos.map((l) => ({ src: l.image.src, alt: l.name, ...fit(l.image) }));
  const logos = list.length > 2 ? [...list, ...list.slice(0, 2).reverse()] : list;
  const track = useRef<HTMLUListElement>(null);
  const busy = useRef(false);
  const [start, setStart] = useState(0);

  // Order is rotated after each slide so the loop never runs out of logos.
  const order = logos.map((_, i) => logos[(i + start) % logos.length]);

  const pendingPrev = useRef(0);

  // In RTL the row runs right → left, so the track travels the other way.
  const travel = () => (track.current && getComputedStyle(track.current).direction === "rtl" ? 1 : -1);

  useIsoLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    if (pendingPrev.current) {
      // Runs before paint, so the rotated-in logo never flashes.
      gsap.fromTo(el, { x: travel() * pendingPrev.current }, { x: 0, duration: 0.7, ease: ease.inOut, onComplete: () => void (busy.current = false) });
      pendingPrev.current = 0;
      return;
    }
    gsap.set(el, { x: 0 });
    busy.current = false;
  }, [start]);

  const slide = (dir: 1 | -1) => {
    const el = track.current;
    if (!el || busy.current) return;
    busy.current = true;
    const items = el.children;
    const reduce = prefersReducedMotion();

    if (dir === 1) {
      const w = (items[0] as HTMLElement).offsetWidth;
      if (reduce) return setStart((s) => (s + 1) % logos.length);
      gsap.to(el, { x: travel() * w, duration: 0.7, ease: ease.inOut, onComplete: () => setStart((s) => (s + 1) % logos.length) });
    } else {
      // Bring the previous logo in from the left: rotate first, then animate from its offset.
      if (!reduce) pendingPrev.current = (items[logos.length - 1] as HTMLElement).offsetWidth;
      setStart((s) => (s - 1 + logos.length) % logos.length);
    }
  };

  return (
    <section id="partners" className={styles.section} aria-labelledby="partners-title">
      <div className={styles.bg} aria-hidden="true">
        <div className={styles.bgInner} data-parallax="40">
          <Image src={t.media.partners.background.src} alt="" fill sizes="100vw" className={styles.bgImg} data-no-mirror />
        </div>
      </div>

      <div className="canvas" style={{ "--h": 1024 } as React.CSSProperties}>
        <div className={`at ${styles.intro}`} style={{ "--x": 48, "--y": 221, "--w": 600 } as React.CSSProperties}>
          <p className="eyebrow" data-reveal>
            {p.eyebrow}
          </p>
          <h2 id="partners-title" className="t-h2" data-reveal-lines>
            {p.title.map((line, i) => (
              <span key={line} className="line-mask">
                <span className={i > 0 ? "t-muted" : undefined}>{line}</span>
              </span>
            ))}
          </h2>
          <p className="t-lead" data-reveal>
            {p.lead[0]}
            <br className={styles.br} /> {p.lead[1]}
          </p>
        </div>

        <dl className={`at ${styles.stats}`} style={{ "--x": 52, "--y": 600, "--w": 931 } as React.CSSProperties} data-reveal-stagger>
          {p.stats.map((s, i) => {
            const value = Number.isFinite(s.value) ? s.value : (fallback[i]?.value ?? 0);
            const suffix = s.suffix ?? fallback[i]?.suffix ?? "";
            return (
              <div key={i} className={styles.stat} style={{ "--sw": widths[i] ?? 170 } as React.CSSProperties} data-reveal-item>
                <dt className={styles.statLabel}>
                  {s.label}
                  <span className={styles.statSub}>{s.sub}</span>
                </dt>
                <dd className={`${styles.statValue} ltr`}>
                  {/* animate-ui odometer: digits roll up from 0 once the stat is in view */}
                  <SlidingNumber number={value} fromNumber={0} inView inViewMargin="0px 0px -12% 0px" />
                  {suffix && <span>{suffix}</span>}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className={`at ${styles.bar}`} style={{ "--x": 48, "--y": 830, "--w": 1792 } as React.CSSProperties} data-reveal>
          <Magnetic strength={0.3} range={70}>
            <button type="button" className={styles.arrow} onClick={() => slide(-1)} aria-label={p.prev}>
              <ChevronLeftBold />
            </button>
          </Magnetic>
          <div className={styles.viewport}>
            <ul ref={track} className={styles.track} aria-label={p.brands} dir="ltr">
              {[...order, ...order].map((l, i) => (
                <li key={`${start}-${i}`} className={styles.logo} aria-hidden={i >= logos.length ? true : undefined}>
                  <Image
                    src={l.src}
                    alt={i >= logos.length ? "" : l.alt}
                    width={l.w}
                    height={l.h}
                    style={{ "--lw": l.w, "--lh": l.h } as React.CSSProperties}
                    draggable={false}
                    data-no-mirror
                  />
                </li>
              ))}
            </ul>
          </div>
          <Magnetic strength={0.3} range={70}>
            <button type="button" className={styles.arrow} onClick={() => slide(1)} aria-label={p.next}>
              <ChevronRightBold />
            </button>
          </Magnetic>
        </div>
      </div>
    </section>
  );
}
