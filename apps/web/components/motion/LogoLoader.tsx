"use client";

import { useEffect, useRef } from "react";
import { LOGO_MARK as M } from "@arapoush/schema";
import { gsap, ease, registerGsap } from "@/lib/animations/motion";
import { startIntro } from "@/lib/animations/intro";
import { handOver, lockScroll, trackLoading } from "@/lib/animations/loading";
import styles from "./LogoLoader.module.css";

type Img = { src: string; width: number; height: number };

const MAX_WAIT_MS = 4000; // never hold visitors longer than this for slow assets
const MIN_DRAW_S = 0.7; // the circle always takes at least this long to close, so a cached load still shows the moment

// Ring centre in the logo image, as fractions of its size (the camera centres on it while it draws).
const RING_X = (M.box.left * 290 + M.center.x) / 290;
const RING_Y = M.center.y / 105;

/** Where the header logo's picture really is (object-fit: contain inside its box). */
function containedRect(img: HTMLImageElement) {
  const r = img.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const aspect = (img.naturalWidth || 290) / (img.naturalHeight || 105);
  const w = Math.min(r.width, r.height * aspect);
  const h = w / aspect;
  return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, width: w, height: h };
}

/**
 * First-visit loader, "cinematic logo": on deep navy, the Arapoush circle draws itself large as the
 * page's real assets load (a spark rides the open end), the red flag locks in with a flash, the
 * name unrolls beside the mark, then the whole logo flies into its place in the header while the
 * navy closes into it like an iris and the hero intro plays underneath.
 * Shown once per session; skipped with reduced motion and in the visual editor (inline script in the
 * layout). A tap, click or key fast-forwards it. Only transform, opacity, clip-path and the ring's
 * dash offset (one small SVG path) animate.
 */
export default function LogoLoader({ light, ink }: { light: Img; ink: Img }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    registerGsap();
    const el = root.current;
    const html = document.documentElement;
    // The header logo stays hidden (globals.css) until the flying copy lands on it.
    const land = () => html.classList.remove("loader-logo");

    if (!el || html.classList.contains("no-loader")) {
      land();
      startIntro();
      return;
    }

    let cancelled = false;
    const release = lockScroll();
    const safety = window.setTimeout(() => {
      release();
      land();
    }, MAX_WAIT_MS + 4000);
    const q = gsap.utils.selector(el);
    const one = (c: string) => q(`.${c}`)[0] as HTMLElement;
    const logo = one(styles.logo);
    const ring = one(styles.ring);
    const spark = one(styles.spark);
    const glow = one(styles.glow);
    const curtain = one(styles.curtain);
    const lightLayers = q(`.${styles.lightLayer}`);
    const inkLayer = one(styles.ink);
    const t0 = performance.now();

    // The camera opens close on the circle: its centre in the middle of the screen, the mark large.
    const L = logo.offsetWidth;
    const H = logo.offsetHeight;
    const markW = L * M.box.width;
    const big = Math.max(1, Math.min(Math.min(window.innerWidth, window.innerHeight) * 0.6, 440) / markW);
    const dx = (RING_X - 0.5) * L;
    const dy = (RING_Y - 0.5) * H;
    gsap.set(logo, { scale: big, x: -dx * big, y: -dy * big, transformOrigin: "50% 50%" });

    // The circle is the progress meter: it closes as the page loads.
    const shown = { p: 0 };
    const render = () => {
      ring.style.strokeDashoffset = String(1 - shown.p);
      // A plain SVG attribute (no measuring): the spark turns round the ring's centre.
      spark.setAttribute("transform", `rotate(${2 + 272 * shown.p} ${M.center.x} ${M.center.y})`);
      glow.style.opacity = String(0.35 + 0.65 * shown.p);
    };
    render();
    const toProgress = (p: number, duration = 0.6) => gsap.to(shown, { p, duration, ease: ease.ui, overwrite: true, onUpdate: render });

    const intro = gsap.timeline();
    intro
      .from(q(`.${styles.track}`), { autoAlpha: 0, duration: 0.6, ease: ease.out }, 0)
      .from(spark, { autoAlpha: 0, duration: 0.3 }, 0.05)
      // a slow push-in of the camera while the ring draws
      .fromTo(q(`.${styles.cam}`), { scale: 0.92 }, { scale: 1, duration: 2.2, ease: ease.settle }, 0);
    toProgress(0.16, 0.8);

    let skip: () => void = () => {};
    const skipped = new Promise<void>((r) => (skip = r));
    const loaded = trackLoading((p) => {
      if (!cancelled) toProgress(0.16 + p * 0.74);
    }, MAX_WAIT_MS);

    let tl: gsap.core.Timeline | undefined;
    let speed = 1;
    const fastForward = () => {
      speed = 2.6;
      tl?.timeScale(speed);
      skip();
    };
    el.addEventListener("pointerdown", fastForward);
    window.addEventListener("keydown", fastForward);

    Promise.race([loaded, skipped]).then(() => {
      if (cancelled) return;
      const elapsed = (performance.now() - t0) / 1000;
      const header = document.querySelector<HTMLImageElement>("[data-loader-target] img");
      // Measured when the flight starts (fonts and layout have settled by then).
      let target: { x: number; y: number; scale: number; cx: number; cy: number } | null = null;
      const measure = () => {
        const r = header ? containedRect(header) : null;
        if (!r) return;
        const box = logo.parentElement!.getBoundingClientRect();
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        target = { x: r.left + r.width / 2 - cx, y: r.top + r.height / 2 - cy, scale: r.width / L, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
      };
      const far = Math.hypot(window.innerWidth, window.innerHeight);

      tl = gsap.timeline({
        delay: speed > 1 ? 0 : Math.max(0, MIN_DRAW_S - elapsed),
        onComplete: () => {
          land();
          el.style.display = "none";
          release();
        },
      });
      tl.timeScale(speed);
      tl.to(shown, { p: 1, duration: 0.55, ease: "power2.inOut", overwrite: true, onUpdate: render })
        .addLabel("lock")
        // The flag locks into the open quarter with a flash and a ripple off the ring.
        .fromTo(q(`.${styles.flag}`), { scale: 0.2, rotation: -50, autoAlpha: 0, svgOrigin: "48 50" }, { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.6, ease: "back.out(1.8)" }, "lock")
        .fromTo(q(`.${styles.flash}`), { scale: 0.4, autoAlpha: 0.7 }, { scale: 1.9, autoAlpha: 0, duration: 0.9, ease: "power2.out" }, "lock")
        .fromTo(q(`.${styles.ripple}`), { scale: 1, autoAlpha: 0.6 }, { scale: 1.65, autoAlpha: 0, duration: 1.1, ease: "power2.out" }, "lock")
        .to(spark, { autoAlpha: 0, duration: 0.2 }, "lock")
        // The camera pulls back and the name unrolls from the mark.
        .addLabel("open", "lock+=0.25")
        .call(() => void intro.kill(), undefined, "open")
        .to(q(`.${styles.cam}`), { scale: 1, duration: 0.75, ease: ease.inOut }, "open")
        .to(logo, { scale: 1, x: 0, y: 0, duration: 0.75, ease: ease.inOut }, "open")
        .fromTo(q(`.${styles.words}`), { clipPath: "inset(0% 36.2% 0% 63.8%)" }, { clipPath: "inset(0% 36.2% 0% 0%)", duration: 0.7, ease: ease.inOut }, "open+=0.1")
        // Fly into the header; the navy closes into the logo like an iris.
        .addLabel("fly", "open+=0.85")
        .call(measure, undefined, "fly")
        .call(handOver, undefined, "fly")
        .to(
          logo,
          {
            x: () => target?.x ?? 0,
            y: () => target?.y ?? -window.innerHeight * 0.3,
            scale: () => target?.scale ?? 0.4,
            duration: 0.95,
            ease: "power4.inOut",
          },
          "fly",
        )
        .fromTo(
          curtain,
          { clipPath: () => `circle(${far}px at ${target?.cx ?? window.innerWidth / 2}px ${target?.cy ?? 0}px)` },
          { clipPath: () => `circle(0px at ${target?.cx ?? window.innerWidth / 2}px ${target?.cy ?? 0}px)`, duration: 0.95, ease: "power3.inOut" },
          "fly",
        )
        .to(glow, { autoAlpha: 0, duration: 0.5 }, "fly")
        // Light logo → header ink as it arrives on the page's own background.
        .to(lightLayers, { autoAlpha: 0, duration: 0.35, ease: "none" }, "fly+=0.6")
        .to(inkLayer, { autoAlpha: 1, duration: 0.35, ease: "none" }, "fly+=0.6")
        // Without a header logo to land on, just fade away.
        .to(logo, { autoAlpha: () => (target ? 1 : 0), duration: 0.3 }, "fly+=0.7");
    });

    return () => {
      cancelled = true;
      intro.kill();
      tl?.kill();
      el.removeEventListener("pointerdown", fastForward);
      window.removeEventListener("keydown", fastForward);
      window.clearTimeout(safety);
      release();
    };
  }, []);

  return (
    <div ref={root} className={styles.loader} aria-hidden="true" data-site-loader>
      <div className={styles.curtain}>
        <div className={styles.glow} />
      </div>
      <div className={styles.frame}>
        <div className={styles.cam}>
          <div className={styles.logo}>
            {/* The name, from the light logo; the mark part is hidden and drawn as vectors instead. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={`${styles.words} ${styles.lightLayer}`} src={light.src} alt="" width={light.width} height={light.height} data-no-mirror />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.ink} src={ink.src} alt="" width={ink.width} height={ink.height} data-no-mirror />
            <span className={styles.ripple} />
            <span className={styles.flash} />
            <svg className={`${styles.mark} ${styles.lightLayer}`} viewBox={M.viewBox} aria-hidden="true">
              <defs>
                <radialGradient id="loader-spark">
                  <stop offset="0" stopColor="#fff" />
                  <stop offset="0.35" stopColor="#cfe1f3" stopOpacity="0.8" />
                  <stop offset="1" stopColor="#92b6dd" stopOpacity="0" />
                </radialGradient>
              </defs>
              <path className={styles.track} d={M.ring} pathLength={1} />
              <path className={styles.ring} d={M.ring} pathLength={1} />
              <path className={styles.flag} d={M.flag} />
              <g className={styles.spark}>
                <circle cx={M.center.x + M.radius} cy={M.center.y} r={9} fill="url(#loader-spark)" />
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
