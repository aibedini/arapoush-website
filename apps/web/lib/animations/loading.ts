// Shared by the site loaders (components/motion/loaders): real loading progress and the hand-over
// to the hero intro.

import { startIntro, INTRO_SEEN_KEY } from "./intro";

function waitForImage(img: HTMLImageElement) {
  if (img.complete) return Promise.resolve();
  return new Promise<void>((resolve) => {
    img.addEventListener("load", () => resolve(), { once: true });
    img.addEventListener("error", () => resolve(), { once: true });
  });
}

/**
 * Follows the real loading state: webfonts plus every image marked `data-critical` (the header logo
 * and the first hero slide). Calls `onProgress` with 0–1 as each finishes, and resolves when all have,
 * or after `maxWait` ms, whichever is first, so a slow asset never holds the visitor.
 */
export function trackLoading(onProgress: (p: number) => void, maxWait: number): Promise<void> {
  const imgs = Array.from(document.querySelectorAll<HTMLImageElement>("img[data-critical]"));
  const tasks: Promise<unknown>[] = [document.fonts ? document.fonts.ready : Promise.resolve(), ...imgs.map(waitForImage)];
  let done = 0;
  tasks.forEach((t) =>
    t.then(() => {
      done += 1;
      onProgress(done / tasks.length);
    }),
  );
  return Promise.race([Promise.all(tasks).then(() => undefined), new Promise<void>((r) => window.setTimeout(r, maxWait))]);
}

/** Starts the hero intro and remembers that this session has seen the loader. */
export function handOver() {
  startIntro();
  try {
    sessionStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {}
}

/** Locks page scroll while a loader covers it; returns the release. */
export function lockScroll() {
  const html = document.documentElement;
  html.style.overflow = "hidden";
  return () => {
    html.style.overflow = "";
  };
}
