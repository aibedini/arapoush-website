import Image, { getImageProps } from "next/image";
import type { CoverShow } from "@arapoush/schema";
import styles from "./CoverImage.module.css";

/** `sizes` for a picture shown 1/w times larger than its frame (a crop zooms in). */
function zoomSizes(sizes: string, zoom: number) {
  if (zoom <= 1.01) return sizes;
  return sizes
    .split(",")
    .map((part) => part.replace(/(\d+(?:\.\d+)?)(vw|px)\s*$/, (_, n: string, u: string) => `${Math.round(Number(n) * zoom)}${u}`))
    .join(",");
}

/**
 * The featured image in one place (blog card, homepage strip, article header), cropped and fitted as
 * the editor chose in OPEX. Fills its positioned parent. Without a crop it is a plain next/image;
 * with one, a box of the crop's shape is fitted with container units and the picture is shifted inside it.
 */
export default function CoverImage({ show, alt, sizes, priority = false, draggable }: { show: CoverShow; alt: string; sizes: string; priority?: boolean; draggable?: boolean }) {
  const { image, crop, fit, bg, tile } = show;
  const W = image.width ?? 1600;
  const H = image.height ?? 900;
  const frameStyle = bg ? { background: bg } : undefined;

  if (!crop && fit !== "repeat") {
    return (
      <div className={styles.frame} style={frameStyle} data-fit={fit}>
        <Image src={image.src} alt={alt} fill priority={priority} sizes={sizes} style={{ objectFit: fit }} draggable={draggable} />
      </div>
    );
  }

  const c = crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const ratio = (c.w * W) / (c.h * H);
  // The picture inside the crop box: scaled so the crop fills the box, shifted to the crop's corner.
  const inner: React.CSSProperties = { width: `${100 / c.w}%`, height: `${100 / c.h}%`, insetInlineStart: `${(-c.x / c.w) * 100}%`, insetBlockStart: `${(-c.y / c.h) * 100}%` };

  if (fit === "repeat") {
    // Tiles of the crop, `tile`% of the frame high; enough of them for frames up to 4:1.
    const rows = Math.ceil(100 / tile);
    const tileW = (tile / 100) * ratio; // in frame heights
    const cols = Math.min(24, Math.ceil(4 / tileW) + 1);
    const count = Math.min(60, rows * cols);
    const { props } = getImageProps({ src: image.src, alt: "", width: W, height: H, sizes: zoomSizes(sizes, Math.min(4, (tile / 100) / c.h)), priority });
    return (
      <div className={styles.frame} style={frameStyle} data-fit="repeat" role="img" aria-label={alt || undefined} aria-hidden={alt ? undefined : true}>
        <div className={styles.tiles} style={{ "--th": `${tile}cqh`, "--tw": `${tile * ratio}cqh` } as React.CSSProperties}>
          {Array.from({ length: count }, (_, i) => (
            <div key={i} className={styles.tile}>
              <div className={styles.inner} style={inner}>
                {/* eslint-disable-next-line @next/next/no-img-element -- one optimized source, repeated */}
                <img {...props} alt="" style={{ ...props.style, width: "100%", height: "100%", objectFit: "fill" }} draggable={draggable} />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.frame} style={frameStyle} data-fit={fit}>
      <div className={styles.crop} data-fit={fit} style={{ "--r": ratio } as React.CSSProperties}>
        <div className={styles.inner} style={inner}>
          <Image src={image.src} alt={alt} fill priority={priority} sizes={zoomSizes(sizes, Math.min(4, 1 / Math.min(c.w, c.h)))} style={{ objectFit: "fill" }} draggable={draggable} />
        </div>
      </div>
    </div>
  );
}
