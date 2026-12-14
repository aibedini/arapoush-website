"use client";

import { useEffect, useRef } from "react";
import { LOGO_MARK as M } from "@arapoush/schema";
import { gsap, ease, registerGsap } from "@/lib/animations/motion";
import { startIntro } from "@/lib/animations/intro";
import { handOver, lockScroll, trackLoading } from "@/lib/animations/loading";
import styles from "./MinimalLoader.module.css";

const MAX_WAIT_MS = 2500; // the quick model never holds anyone longer than this

/**
 * First-visit loader, "minimal": on the page's own paper colour, a small Arapoush circle closes as
 * the page loads, the red flag clicks in, and the screen fades to the page. About a second on a
 * warm cache. Shown once per session; skipped with reduced motion and in the visual editor.
 * Only transform, opacity and the ring's dash offset animate.
 */
export default function MinimalLoader() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerGsap();
    const el = root.current;
    if (!el || document.documentElement.classList.contains("no-loader")) {
      startIntro();
      return;
    }
    let cancelled = false;
    const release = lockScroll();
    const safety = window.setTimeout(release, MAX_WAIT_MS + 2500);
    const q = gsap.utils.selector(el);
    const ring = q(`.${styles.ring}`)[0] as HTMLElement;
    const shown = { p: 0 };
    const render = () => {
      ring.style.strokeDashoffset = String(1 - shown.p);
    };
    const toProgress = (p: number, duration = 0.45) => gsap.to(shown, { p, duration, ease: ease.ui, overwrite: true, onUpdate: render });
    toProgress(0.2, 0.5);
    const loaded = trackLoading((p) => {
      if (!cancelled) toProgress(0.2 + p * 0.7);
    }, MAX_WAIT_MS);

    let tl: gsap.core.Timeline | undefined;
    loaded.then(() => {
      if (cancelled) return;
      tl = gsap.timeline({
        onComplete: () => {
          el.style.display = "none";
          release();
        },
      });
      tl.to(shown, { p: 1, duration: 0.35, ease: "power2.inOut", overwrite: true, onUpdate: render })
        .fromTo(q(`.${styles.flag}`), { scale: 0.3, autoAlpha: 0, svgOrigin: "48 50" }, { scale: 1, autoAlpha: 1, duration: 0.35, ease: "back.out(2)" })
        .call(handOver, undefined, "+=0.05")
        .to(q(`.${styles.mark}`), { scale: 0.9, autoAlpha: 0, duration: 0.35, ease: ease.ui }, "<")
        .to(el, { autoAlpha: 0, duration: 0.4, ease: "none" }, "<+0.1");
    });

    return () => {
      cancelled = true;
      tl?.kill();
      window.clearTimeout(safety);
      release();
    };
  }, []);

  return (
    <div ref={root} className={styles.loader} aria-hidden="true" data-site-loader>
      <svg className={styles.mark} viewBox={M.viewBox} aria-hidden="true">
        <path className={styles.track} d={M.ring} pathLength={1} />
        <path className={styles.ring} d={M.ring} pathLength={1} />
        <path className={styles.flag} d={M.flag} />
      </svg>
    </div>
  );
}
