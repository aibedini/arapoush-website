import Image from "next/image";
import { pickL, type BlockKind, type BlockProps } from "@arapoush/schema";
import type { Dictionary, Locale } from "@/lib/i18n";
import { getForm } from "@/lib/content/forms";
import OpexForm from "@/components/forms/LazyOpexForm";
import RollText from "@/components/ui/RollText";
import MaybeLink from "@/components/ui/MaybeLink";
import { findPart } from "@/lib/parts";
import PartViewer from "./PartViewer";
import BlockTabs from "./BlockTabs";
import { localeMeta } from "@/lib/i18n";
import styles from "./Block.module.css";

type Props = { kind: BlockKind; id: string; props: BlockProps; t: Dictionary; locale: Locale };

/** Text with blank-line paragraphs. */
function Paragraphs({ text, className }: { text: string; className?: string }) {
  if (!text) return null;
  return (
    <>
      {text.split(/\n{2,}/).map((p, i) => (
        <p key={i} className={className}>
          {p}
        </p>
      ))}
    </>
  );
}

/**
 * Page-builder blocks (P12): sections operators add, order and fill in the visual editor. Server
 * components (no client JS except the form), in the site's own type and spacing.
 */
export default function Block({ kind, id, props: p, t, locale }: Props) {
  const L = (l: Parameters<typeof pickL>[0]) => pickL(l, locale);
  const tone = p.tone === "dark" ? styles.dark : "";
  const titleId = `${id}-title`;
  const eyebrow = L(p.eyebrow);
  const title = L(p.title);
  const head = (
    <>
      {eyebrow && (
        <p className="eyebrow" data-reveal>
          {eyebrow}
        </p>
      )}
      {title && (
        <h2 id={titleId} className={styles.h2} data-reveal>
          {title}
        </h2>
      )}
    </>
  );
  const button = p.button?.href && L(p.button.label) && (
    <div data-reveal>
      <MaybeLink href={p.button.href} className={`btn ${p.tone === "dark" ? "btn--light" : ""}`}>
        <RollText text={L(p.button.label)} />
      </MaybeLink>
    </div>
  );

  switch (kind) {
    case "spacer":
      return <div aria-hidden="true" className={styles.spacer} data-size={p.size ?? "m"} />;
    case "richText":
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow}`}>
            {head}
            <div className={styles.prose} data-reveal>
              <Paragraphs text={L(p.body)} />
            </div>
          </div>
        </section>
      );
    case "imageText":
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.split}`} data-side={p.imageSide ?? "end"}>
            <div className={styles.copy}>
              {head}
              <div className={styles.prose} data-reveal>
                <Paragraphs text={L(p.body)} />
              </div>
              {button}
            </div>
            {p.image?.src && (
              <div className={styles.media} data-reveal>
                <Image src={p.image.src} alt={L(p.image.alt)} width={p.image.width ?? 1200} height={p.image.height ?? 900} sizes="(max-width: 900px) 100vw, 50vw" />
              </div>
            )}
          </div>
        </section>
      );
    case "cta":
      return (
        <section id={id} className={`${styles.block} ${styles.cta} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow} ${styles.center}`}>
            {head}
            <Paragraphs text={L(p.body)} className={styles.lead} />
            {button}
          </div>
        </section>
      );
    case "faq":
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow}`}>
            {head}
            <div className={styles.faq} data-reveal>
              {(p.items ?? []).map((it, i) =>
                L(it.q) ? (
                  <details key={i} className={styles.qa}>
                    <summary>{L(it.q)}</summary>
                    <div className={styles.prose}>
                      <Paragraphs text={L(it.a)} />
                    </div>
                  </details>
                ) : null,
              )}
            </div>
          </div>
        </section>
      );
    case "product3d": {
      // The 3D studio's approved parts; without them (or with "photo") the photo stands alone.
      const bodyPart = findPart(p.bodyPart);
      const closurePart = findPart(p.closurePart);
      // A shoulder (شانه) sits on the body and the closure on its neck; alone it has nothing to sit on.
      const shoulderPart = bodyPart ? findPart(p.shoulderPart) : undefined;
      const has3d = p.display !== "photo" && !!(bodyPart || closurePart);
      const photo = p.display !== "model" && p.image?.src;
      if (!has3d && !photo) return null;
      const name = L(bodyPart?.name) || L(closurePart?.name) || title;
      const mount = (x: typeof bodyPart) => (x ? { src: x.src, axis: x.axis, anchorMm: x.anchorMm, ...(x.look ? { look: x.look } : {}), ...(x.neck ? { neck: { anchorMm: x.neck.anchorMm } } : {}) } : null);
      const viewer = has3d && <PartViewer body={mount(bodyPart)} shoulder={mount(shoulderPart)} closure={mount(closurePart)} label={t.common.model3d.replace("{name}", name)} hint={t.common.model3dHint} />;
      const image = photo && (
        <div className={styles.media}>
          <Image src={p.image!.src} alt={L(p.image!.alt) || name} width={p.image!.width ?? 1200} height={p.image!.height ?? 1200} sizes={has3d ? "(max-width: 600px) 100vw, (max-width: 900px) 50vw, 25vw" : "(max-width: 900px) 100vw, 50vw"} />
        </div>
      );
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.split}`} data-side={p.imageSide ?? "end"}>
            <div className={styles.copy}>
              {head}
              <div className={styles.prose} data-reveal>
                <Paragraphs text={L(p.body)} />
              </div>
              {button}
            </div>
            <div className={`${styles.media} ${viewer && image ? styles.pair : ""}`} data-reveal>
              {viewer}
              {image}
            </div>
          </div>
        </section>
      );
    }
    case "gallery": {
      const items = (p.gallery ?? []).filter((x) => x.image?.src);
      if (!items.length) return null;
      const cols = Number(p.columns ?? 3);
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={styles.inner}>
            {head}
            <ul className={styles.gallery} style={{ "--cols": cols } as React.CSSProperties} data-reveal>
              {items.map((x, i) => (
                <li key={i}>
                  <figure>
                    <Image src={x.image!.src} alt={L(x.caption) ? "" : L(x.image!.alt)} width={x.image!.width ?? 1200} height={x.image!.height ?? 900} sizes={`(max-width: 600px) 100vw, (max-width: 900px) 50vw, ${Math.round(100 / cols)}vw`} />
                    {L(x.caption) && <figcaption>{L(x.caption)}</figcaption>}
                  </figure>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    }
    case "stats": {
      const items = (p.stats ?? []).filter((x) => L(x.value));
      if (!items.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={styles.inner}>
            {head}
            <dl className={styles.stats} data-reveal>
              {items.map((x, i) => (
                <div key={i}>
                  <dt>{L(x.label)}</dt>
                  <dd>{L(x.value)}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      );
    }
    case "logos": {
      const items = (p.logos ?? []).filter((x) => x.image?.src);
      if (!items.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={styles.inner}>
            {head}
            <ul className={styles.logos} data-reveal>
              {items.map((x, i) => {
                const img = <Image src={x.image!.src} alt={L(x.name) || L(x.image!.alt)} width={x.image!.width ?? 320} height={x.image!.height ?? 160} sizes="(max-width: 600px) 40vw, 200px" />;
                return <li key={i}>{x.href ? <MaybeLink href={x.href}>{img}</MaybeLink> : img}</li>;
              })}
            </ul>
          </div>
        </section>
      );
    }
    case "testimonial": {
      const items = (p.quotes ?? []).filter((x) => L(x.quote));
      if (!items.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={styles.inner}>
            {head}
            <div className={styles.quotes} data-reveal>
              {items.map((x, i) => (
                <figure key={i} className={styles.quote}>
                  <blockquote>
                    <Paragraphs text={L(x.quote)} />
                  </blockquote>
                  <figcaption>
                    {x.image?.src && <Image src={x.image.src} alt="" width={96} height={96} sizes="48px" />}
                    <span>
                      <b>{L(x.name)}</b>
                      {L(x.role) && <span>{L(x.role)}</span>}
                    </span>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      );
    }
    case "video": {
      // Only the site's own files: no third-party players or trackers.
      const src = p.video && /^\/(media|videos)\/[\w\-./]+\.(mp4|webm)$/i.test(p.video) && !p.video.includes("..") ? p.video : null;
      if (!src) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow}`}>
            {head}
            <Paragraphs text={L(p.body)} className={styles.lead} />
            <video className={styles.video} controls preload="none" playsInline poster={p.image?.src} aria-label={title || undefined}>
              <source src={src} type={src.toLowerCase().endsWith(".webm") ? "video/webm" : "video/mp4"} />
            </video>
          </div>
        </section>
      );
    }
    case "tabs": {
      const tabs = (p.tabs ?? []).map((x) => ({ title: L(x.title), body: L(x.body) })).filter((x) => x.title);
      if (!tabs.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow}`}>
            {head}
            <BlockTabs tabs={tabs} dir={localeMeta[locale].dir} />
          </div>
        </section>
      );
    }
    case "compare": {
      const cols = (p.compareHead ?? []).map(L);
      const rows = (p.compareRows ?? []).filter((r) => L(r.label));
      if (!cols.length || !rows.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={styles.inner}>
            {head}
            <Paragraphs text={L(p.body)} className={styles.lead} />
            <div className={styles.tableWrap} data-reveal tabIndex={0} role="region" aria-label={cols.join(" / ")}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <td />
                    {cols.map((c, i) => (
                      <th key={i} scope="col">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <th scope="row">{L(r.label)}</th>
                      {cols.map((_, j) => (
                        <td key={j}>{L(r.cells?.[j])}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      );
    }
    case "timeline": {
      const items = (p.events ?? []).filter((x) => L(x.title) || L(x.year));
      if (!items.length) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.narrow}`}>
            {head}
            <ol className={styles.timeline}>
              {items.map((x, i) => (
                <li key={i} data-reveal>
                  <span className={styles.year}>{L(x.year)}</span>
                  <div>
                    {L(x.title) && <h3>{L(x.title)}</h3>}
                    <Paragraphs text={L(x.body)} className={styles.lead} />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      );
    }
    case "form": {
      const form = p.form ? getForm(p.form) : undefined;
      if (!form) return null;
      return (
        <section id={id} className={`${styles.block} ${tone}`} aria-labelledby={title ? titleId : undefined}>
          <div className={`${styles.inner} ${styles.formGrid}`}>
            <div className={styles.copy}>
              {head}
              <div className={styles.prose} data-reveal>
                <Paragraphs text={L(p.body) || L(form.intro)} />
              </div>
            </div>
            <div className={styles.formCard}>
              <OpexForm form={form} t={t.forms} locale={locale} page={`/${locale}#${id}`} />
            </div>
          </div>
        </section>
      );
    }
  }
}
