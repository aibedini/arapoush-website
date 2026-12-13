import type { CSSProperties, ReactNode } from "react";
import type { SectionLook } from "@arapoush/schema";
import type { Locale } from "@/lib/i18n";
import { lookColour } from "@/lib/look";
import styles from "./SectionFrame.module.css";

/**
 * Places a section on the page from its look (phase 3): background, extra space per device, a
 * contained width, an `#anchor`, and hiding per device or language. Without a look it adds nothing.
 * Hiding per device is CSS only, so the server renders one page for every screen.
 */
export default function SectionFrame({ look, locale, children }: { look?: SectionLook; locale: Locale; children: ReactNode }) {
  if (!look) return <>{children}</>;
  if (look.hideLocales?.includes(locale)) return null;
  const bg = lookColour(look.background);
  const style: CSSProperties & Record<`--${string}`, string> = {};
  if (bg) style["--frame-bg"] = bg;
  if (look.backgroundImage) style["--frame-img"] = `url("${encodeURI(look.backgroundImage.src)}")`;
  const hide = look.hideOn ?? [];
  return (
    <div
      id={look.anchor || undefined}
      className={styles.frame}
      style={style}
      data-bg={bg || look.backgroundImage ? "" : undefined}
      data-ink={look.ink && look.ink !== "auto" ? look.ink : undefined}
      data-width={look.width === "contained" ? "contained" : undefined}
      data-sb={look.spaceBefore && look.spaceBefore !== "none" ? look.spaceBefore : undefined}
      data-sa={look.spaceAfter && look.spaceAfter !== "none" ? look.spaceAfter : undefined}
      data-sb-t={look.tablet?.spaceBefore}
      data-sa-t={look.tablet?.spaceAfter}
      data-sb-m={look.mobile?.spaceBefore}
      data-sa-m={look.mobile?.spaceAfter}
      data-hide-d={hide.includes("desktop") ? "" : undefined}
      data-hide-t={hide.includes("tablet") ? "" : undefined}
      data-hide-m={hide.includes("mobile") ? "" : undefined}
    >
      {children}
    </div>
  );
}
