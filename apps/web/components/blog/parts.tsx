import Image from "next/image";
import Link from "next/link";
import { coverFor, headings, parseInline, type BlogBlock, type Inline as InlineNode } from "@arapoush/schema";
import CoverImage from "./CoverImage";
import { localeMeta, type Locale } from "@/lib/i18n";
import { authorPath, blogPath, categoryPath, fill, pagePath, tx, type BlogCard, type BlogPage } from "@/lib/blog";
import styles from "./Blog.module.css";

/** Locale-prefixed site path. */
export const at = (locale: Locale, path: string) => `/${locale}${path}`;
export const dateFmt = (locale: Locale) => new Intl.DateTimeFormat(localeMeta[locale].intl, { year: "numeric", month: "long", day: "numeric" });

const MARK_TAG = { b: "strong", i: "em", u: "u", s: "s", mark: "mark", sup: "sup", sub: "sub" } as const;

function Nodes({ nodes, locale }: { nodes: InlineNode[]; locale: Locale }) {
  return (
    <>
      {nodes.map((x, i) => {
        if (x.t === "text") return x.v;
        if (x.t === "code") return <code key={i}>{x.v}</code>;
        if (x.t === "a") {
          const inner = <Nodes nodes={x.c} locale={locale} />;
          if (x.external)
            return (
              <a key={i} href={x.href} rel="noopener" target="_blank">
                {inner}
              </a>
            );
          // Internal links without a locale get the reader's.
          const href = /^\/(fa|en|tr)(\/|$)/.test(x.href) || x.href.startsWith("#") ? x.href : at(locale, x.href);
          return (
            <Link key={i} href={href}>
              {inner}
            </Link>
          );
        }
        const Tag = MARK_TAG[x.t];
        return (
          <Tag key={i}>
            <Nodes nodes={x.c} locale={locale} />
          </Tag>
        );
      })}
    </>
  );
}

/** A post's inline markup (bold, italic, underline, strike, highlight, code, sup/sub, links; schema/blog.ts). */
export function Inline({ text, locale }: { text: string; locale: Locale }) {
  return <Nodes nodes={parseInline(text)} locale={locale} />;
}

export function Breadcrumbs({ items, label }: { items: [string, string | null][]; label: string }) {
  return (
    <nav className={styles.crumbs} aria-label={label}>
      <ol>
        {items.map(([name, href], i) => (
          <li key={i}>{href && i < items.length - 1 ? <Link href={href}>{name}</Link> : <span aria-current={i === items.length - 1 ? "page" : undefined}>{name}</span>}</li>
        ))}
      </ol>
    </nav>
  );
}

export function PostCard({ post, page, locale, featured = false, priority = false }: { post: BlogCard; page: BlogPage; locale: Locale; featured?: boolean; priority?: boolean }) {
  const fmt = dateFmt(locale);
  const cover = coverFor(post.cover, post.coverViews, "card");
  return (
    <article className={styles.card}>
      {cover && (
        <div className={styles.cardMedia}>
          <CoverImage show={cover} alt="" priority={priority} sizes={featured ? "(max-width: 899px) 100vw, 60vw" : "(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 33vw"} />
        </div>
      )}
      <div className={styles.cardBody}>
        <div className={styles.meta}>
          {post.featured && featured && <span className={styles.badge}>{tx(page.labels.featured, locale)}</span>}
          {post.category?.slug ? (
            <Link className={styles.cat} href={at(locale, categoryPath(post.category.slug))}>
              {post.category.name}
            </Link>
          ) : post.category ? (
            <span className={styles.cat}>{post.category.name}</span>
          ) : null}
          <time dateTime={post.publishedAt}>{fmt.format(new Date(post.publishedAt))}</time>
          <span>{fill(tx(page.labels.minutes, locale), { n: post.readingMinutes.toLocaleString(localeMeta[locale].intl) })}</span>
        </div>
        <h3 className={styles.cardTitle}>
          <Link href={at(locale, blogPath(post.slug))}>{post.title}</Link>
        </h3>
        {post.excerpt && <p className={styles.excerpt}>{post.excerpt}</p>}
      </div>
    </article>
  );
}

export function PostGrid({ items, page, locale, featureFirst = false }: { items: BlogCard[]; page: BlogPage; locale: Locale; featureFirst?: boolean }) {
  if (!items.length) return <p className={styles.empty}>{tx(page.labels.empty, locale)}</p>;
  return (
    <ul className={styles.grid}>
      {items.map((p, i) => (
        <li key={p.id} className={featureFirst && i === 0 ? styles.featured : undefined}>
          <PostCard post={p} page={page} locale={locale} featured={featureFirst && i === 0} priority={i === 0} />
        </li>
      ))}
    </ul>
  );
}

/** Real links per page (crawlable), with rel prev/next semantics in the labels. */
export function Pager({ page, pages, locale, label, make }: { page: number; pages: number; locale: Locale; label: BlogPage["labels"]; make?: (n: number) => string }) {
  if (pages <= 1) return null;
  const href = (n: number) => at(locale, (make ?? pagePath)(n));
  const nums = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2);
  const fmtN = (n: number) => n.toLocaleString(localeMeta[locale].intl);
  return (
    <nav className={styles.pager} aria-label={tx(label.pagination, locale)}>
      {page > 1 && (
        <Link href={href(page - 1)} rel="prev">
          {tx(label.prev, locale)}
        </Link>
      )}
      {nums.map((n, i) => (
        <span key={n} style={{ display: "contents" }}>
          {i > 0 && n - nums[i - 1]! > 1 && <span aria-hidden="true">…</span>}
          <Link href={href(n)} aria-current={n === page ? "page" : undefined} aria-label={fill(tx(label.page, locale), { n: fmtN(n) })}>
            {fmtN(n)}
          </Link>
        </span>
      ))}
      {page < pages && (
        <Link href={href(page + 1)} rel="next">
          {tx(label.next, locale)}
        </Link>
      )}
    </nav>
  );
}

export function CategoryChips({ cats, current, page, locale }: { cats: { name: string; slug: string }[]; current?: string; page: BlogPage; locale: Locale }) {
  if (!cats.length) return null;
  return (
    <nav aria-label={tx(page.labels.categories, locale)}>
      <ul className={styles.chips}>
        <li>
          <Link className={styles.chip} href={at(locale, blogPath())} aria-current={!current ? "page" : undefined}>
            {tx(page.labels.all, locale)}
          </Link>
        </li>
        {cats.map((c) => (
          <li key={c.slug}>
            <Link className={styles.chip} href={at(locale, categoryPath(c.slug))} aria-current={current === c.slug ? "page" : undefined}>
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

type ListItem = { text: string; kids: ListItem[] };
/** Flat items with nesting levels → a tree (a level can only go one deeper than the item before it). */
function nest(items: string[], indent: number[] = []) {
  const root: ListItem[] = [];
  const stack: ListItem[][] = [root];
  items.forEach((text, i) => {
    const lvl = Math.min(indent[i] ?? 0, stack.length - 1, 3);
    stack.length = lvl + 1;
    const item = { text, kids: [] };
    stack[lvl]!.push(item);
    stack.push(item.kids);
  });
  return root;
}
function ListBlock({ b, locale }: { b: Extract<BlogBlock, { kind: "list" }>; locale: Locale }) {
  const List = b.ordered ? "ol" : "ul";
  const render = (items: ListItem[], top: boolean) => (
    <List data-align={top ? b.align : undefined}>
      {items.map((it, i) => (
        <li key={i}>
          <Inline text={it.text} locale={locale} />
          {it.kids.length > 0 && render(it.kids, false)}
        </li>
      ))}
    </List>
  );
  return render(nest(b.items, b.indent), true);
}

/** The post body: semantic HTML from blocks; headings get the anchors the table of contents links to. */
export function ArticleBody({ body, locale, textAlign = "start" }: { body: BlogBlock[]; locale: Locale; textAlign?: "start" | "justify" }) {
  const anchors = new Map(headings(body).map((h) => [h.blockId, h.anchor]));
  return (
    <div className={styles.prose} data-text-align={textAlign}>
      {body.map((b) => {
        switch (b.kind) {
          case "p":
            return (
              <p key={b.id} data-align={b.align}>
                <Inline text={b.text} locale={locale} />
              </p>
            );
          case "h": {
            const H = b.level === 2 ? "h2" : b.level === 3 ? "h3" : "h4";
            return (
              <H key={b.id} id={anchors.get(b.id)} data-align={b.align}>
                <Inline text={b.text} locale={locale} />
              </H>
            );
          }
          case "list":
            return <ListBlock key={b.id} b={b} locale={locale} />;
          case "code":
            return (
              <pre key={b.id} className={styles.code} dir="ltr" tabIndex={0} data-lang={b.lang || undefined}>
                <code>{b.text}</code>
              </pre>
            );
          case "hr":
            return <hr key={b.id} />;
          case "image":
            return (
              <figure key={b.id}>
                <Image src={b.image.src} alt={b.image.alt ?? ""} width={b.image.width ?? 1600} height={b.image.height ?? 900} sizes="(max-width: 767px) 100vw, 46rem" />
                {b.caption && <figcaption>{b.caption}</figcaption>}
              </figure>
            );
          case "quote":
            return (
              <blockquote key={b.id} data-align={b.align}>
                <p>
                  <Inline text={b.text} locale={locale} />
                </p>
                {b.cite && <footer>{b.cite}</footer>}
              </blockquote>
            );
          case "callout":
            return (
              <aside key={b.id} className={styles.callout} data-tone={b.tone} data-align={b.align}>
                {b.title && <strong>{b.title}</strong>}
                <Inline text={b.text} locale={locale} />
              </aside>
            );
          case "table":
            return (
              <div key={b.id} className={styles.tableWrap} role="region" aria-label={b.caption || undefined} tabIndex={0}>
                <table>
                  {b.caption && <caption>{b.caption}</caption>}
                  {b.head.some(Boolean) && (
                    <thead>
                      <tr>
                        {b.head.map((h, i) => (
                          <th key={i} scope="col">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {b.rows.map((r, i) => (
                      <tr key={i}>
                        {r.map((c, j) => (
                          <td key={j}>{c}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          case "cta": {
            const href = /^\/(fa|en|tr)(\/|$)/.test(b.href) || /^(https:|#)/.test(b.href) ? b.href : at(locale, b.href);
            return (
              <div key={b.id} className={styles.cta}>
                <p>{b.text}</p>
                <Link className={styles.ctaBtn} href={href}>
                  {b.button}
                </Link>
              </div>
            );
          }
        }
      })}
    </div>
  );
}

/** `bare`: the list only (inside the mobile fold-out, which has its own title). */
export function Toc({ body, title, className, bare = false }: { body: BlogBlock[]; title: string; className?: string; bare?: boolean }) {
  const h = headings(body);
  if (h.length < 2) return null;
  return (
    <nav className={bare ? styles.toc : `${styles.panel} ${styles.toc} ${className ?? ""}`} aria-label={title}>
      {!bare && <h2>{title}</h2>}
      <ol>
        {h.map((x) => (
          <li key={x.anchor} className={x.level === 3 ? styles.sub : undefined}>
            <a href={`#${x.anchor}`}>{x.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

export const authorHref = (locale: Locale, slug: string) => at(locale, authorPath(slug));
