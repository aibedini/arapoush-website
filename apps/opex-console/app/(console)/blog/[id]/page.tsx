"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { BLOG_PRODUCTS, bodyText, emptyTranslation, isLive, latinSlug, LOCALES, slugify, type BlogFaq, type BlogPostData, type BlogSource, type BlogTranslation, type Locale } from "@arapoush/schema";
import { AiTranslateButton } from "@/components/AiTranslate";
import { api, ApiError } from "@/lib/api";
import { can, useAction, useApi, useMe } from "@/lib/hooks";
import { ago, when } from "@/lib/fa";
import { ErrorNote, Loading, PageHead } from "@/components/ui";
import { ImagePick, Lines } from "../_components/BlockEditor";
import { RichEditor } from "../_components/RichEditor";
import { CoverEditor } from "../_components/CoverEditor";
import { SeoPanel } from "../_components/SeoPanel";
import { AiDraftDialog, SuggestionPanel, type AiStatus, type Suggestion } from "../_components/AiTools";
import { LOCALE_NAME, nm, PRODUCT_NAME, siteBase, STATUS, type PostDetail, type PostSummary, type Taxonomy } from "../_components/lib";

type Rev = { id: string; number: number; createdAt: string; author: string | null; note: string | null; published: boolean; draft: boolean };

/** Empty image blocks and blank list rows would fail validation; they are dropped on save. */
function clean(d: BlogPostData): BlogPostData {
  const translations = Object.fromEntries(
    Object.entries(d.translations).map(([l, t]) => [
      l,
      {
        ...t,
        body: t.body.filter((b) => b.kind !== "image" || !!b.image.src).map((b) => (b.kind === "list" ? { ...b, items: b.items.filter((x) => x.trim()) } : b)),
        keyTakeaways: t.keyTakeaways.filter((x) => x.trim()),
        keywords: (t.keywords ?? []).filter((x) => x.trim()),
        faq: t.faq.filter((f) => f.q.trim() || f.a.trim()),
        sources: t.sources.filter((s) => s.url.trim()),
        seo: { ...t.seo, canonical: t.seo.canonical?.trim() || undefined },
      },
    ]),
  ) as BlogPostData["translations"];
  return { ...d, translations };
}

const toLocalInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export default function PostEditor() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const router = useRouter();
  const post = useApi<PostDetail>(`/v1/manage/blog/posts/${id}`);
  const tax = useApi<Taxonomy>("/v1/manage/blog/taxonomy");
  const others = useApi<PostSummary[]>("/v1/manage/blog/posts?status=published");
  const revs = useApi<Rev[]>(`/v1/manage/blog/posts/${id}/revisions`);
  const aiSt = useApi<AiStatus>("/v1/manage/ai/status");
  const act = useAction();
  const [data, setData] = useState<BlogPostData | null>(null);
  const [base, setBase] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loc, setLoc] = useState<Locale>("fa");
  const [at, setAt] = useState(() => toLocalInput(new Date(Date.now() + 86_400_000)));
  const [newTag, setNewTag] = useState("");
  const [newCat, setNewCat] = useState<string | null>(null);
  const [drafting, setDrafting] = useState(false);
  const [sugg, setSugg] = useState<Suggestion | null>(null);
  const slugTouched = useRef<Partial<Record<Locale, boolean>>>({});

  useEffect(() => {
    if (post.data && !data) {
      setData(post.data.data);
      setBase(post.data.draftRevisionId);
      for (const l of LOCALES) if (post.data.data.translations[l]?.slug) slugTouched.current[l] = true;
    }
  }, [post.data, data]);

  const p = post.data;
  const editable = !!p?.can.edit && p.status !== "archived";
  const update = (fn: (d: BlogPostData) => BlogPostData) => {
    setData((d) => (d ? fn(d) : d));
    setDirty(true);
  };
  const tr = data?.translations[loc];
  const setTr = (patch: Partial<BlogTranslation>) => update((d) => ({ ...d, translations: { ...d.translations, [loc]: { ...(d.translations[loc] ?? emptyTranslation()), ...patch } } }));

  const save = useCallback(async () => {
    if (!data) return null;
    const r = await api<{ revisionId: string; revision: number; changed: boolean }>(`/v1/manage/blog/posts/${id}`, { method: "PUT", body: { data: clean(data), baseRevisionId: base } });
    setBase(r.revisionId);
    setDirty(false);
    post.reload();
    revs.reload();
    return r;
  }, [data, base, id, post, revs]);
  const saveAction = () => act.run(save, "ذخیره شد.");
  const thenSave = async () => {
    if (dirty) await save();
  };

  // Ctrl+S saves; leaving with unsaved changes asks first.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (editable && dirty) void act.run(save, "ذخیره شد.");
      }
    };
    const leave = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("beforeunload", leave);
    };
  }, [dirty, editable, save, act]);

  const call = (path: string, body: unknown, ok: string, method = "POST") =>
    act.run(async () => {
      await thenSave();
      await api(`/v1/manage/blog/posts/${id}${path}`, { method, body });
      post.reload();
      revs.reload();
    }, ok);
  const preview = () => {
    // The tab opens inside the click: opened after the save and the request, browsers block it as a popup.
    const tab = window.open("about:blank", "_blank");
    return act.run(async () => {
      try {
        await thenSave();
        const r = await api<{ url: string }>(`/v1/manage/blog/posts/${id}/preview`, { body: { locale: loc } });
        if (tab) {
          tab.opener = null;
          tab.location.href = r.url;
        } else window.location.assign(r.url);
      } catch (e) {
        tab?.close();
        throw e;
      }
    });
  };
  /** An ASCII slug: from the English title when there is one (it reads best), else transliterated. */
  const autoSlug = (l: Locale, title: string) => {
    const en = data?.translations.en?.title?.trim();
    return latinSlug(l !== "en" && en ? en : title) || slugify(title);
  };
  /** Manual translation: the source text is copied in to translate in place; it stays off the site until switched on. */
  const copyFrom = (from: Locale) =>
    (!tr?.title || confirm(`متن فعلی ${LOCALE_NAME[loc]} با متن ${LOCALE_NAME[from]} جایگزین شود؟`)) &&
    (() => {
      const src = structuredClone(data!.translations[from]!);
      setTr({ ...src, slug: "", enabled: false, seo: { ...src.seo, canonical: undefined } });
      slugTouched.current[loc] = false;
    })();
  const addCategory = () =>
    act.run(async () => {
      const name = newCat?.trim();
      if (!name) return;
      const slug = latinSlug(name) || slugify(name);
      const r = await api<{ id: string }>("/v1/manage/blog/categories", { body: { name: { [loc]: name }, slug: { fa: slug, en: slug, tr: slug } } });
      setNewCat(null);
      tax.reload();
      update((d) => ({ ...d, categoryId: r.id }));
    }, "دسته ساخته شد. نام و نشانی آن در زبان‌های دیگر را در «تنظیمات بلاگ» کامل کنید.");
  const ai = !!aiSt.data?.text;
  /** AI suggestions for this language: slug, keyphrase, keywords, tags, SEO title and description. */
  const suggest = () =>
    act.run(async () => {
      await thenSave();
      const t = data!.translations[loc]!;
      setSugg(
        await api<Suggestion>("/v1/manage/blog/ai/suggest", {
          body: { locale: loc, title: t.title, excerpt: t.excerpt, text: bodyText(t.body).slice(0, 60_000), tags: (tax.data?.tags ?? []).map((x) => nm(x.name)) },
        }),
      );
    });
  const applySuggestion = (part: keyof Suggestion | "all") =>
    act.run(async () => {
      if (!sugg || !tr) return;
      const all = part === "all";
      const patch: Partial<BlogTranslation> = {};
      if ((all || part === "slug") && sugg.slug) {
        patch.slug = sugg.slug;
        slugTouched.current[loc] = true;
      }
      if (all || part === "keywords") patch.keywords = [...new Set([...(tr.keywords ?? []), ...sugg.keywords])].slice(0, 15);
      if ((all && !tr.excerpt.trim()) || part === "excerpt") patch.excerpt = sugg.excerpt;
      const seo = { ...tr.seo };
      if (all || part === "keyphrase") seo.keyphrase = sugg.keyphrase;
      if (all || part === "seoTitle") seo.title = sugg.seoTitle;
      if (all || part === "seoDescription") seo.description = sugg.seoDescription;
      setTr({ ...patch, seo });
      if (all || part === "tags") {
        // Existing tags are ticked; new ones are created (authors may add tags).
        const ids: string[] = [];
        for (const name of sugg.tags) {
          const found = tax.data?.tags.find((x) => Object.values(x.name).some((n) => n?.trim() === name));
          if (found) ids.push(found.id);
          else ids.push((await api<{ id: string }>("/v1/manage/blog/tags", { body: { name: { [loc]: name }, slug: latinSlug(name) || slugify(name) } }).catch(() => ({ id: "" }))).id);
        }
        tax.reload();
        update((d) => ({ ...d, tagIds: [...new Set([...d.tagIds, ...ids.filter(Boolean)])].slice(0, 20) }));
      }
      if (all) setSugg(null);
    });
  const makeCover = () =>
    act.run(async () => {
      const t = data!.translations[loc] ?? data!.translations.fa ?? data!.translations.en;
      if (!t?.title.trim()) throw new Error("اول عنوان مقاله را بنویسید.");
      const r = await api<{ image: NonNullable<BlogPostData["cover"]> }>("/v1/manage/blog/ai/cover", { body: { title: t.title, topic: t.excerpt.slice(0, 1000) } });
      update((d) => ({ ...d, cover: r.image }));
    }, "تصویر شاخص ساخته و در رسانه ذخیره شد. اگر نپسندیدید، دوباره بسازید یا عوض کنید؛ با «ذخیره» روی مقاله می‌ماند.");
  /** AI draft of this language from another one: fills the fields; nothing is saved until "ذخیره". */
  const translate = (from: Locale) =>
    (!tr?.title || confirm(`متن فعلی ${LOCALE_NAME[loc]} با ترجمهٔ ماشینی جایگزین شود؟`)) &&
    act.run(async () => {
      const r = await api<Pick<BlogTranslation, "title" | "excerpt" | "body" | "keyTakeaways" | "faq" | "keywords"> & { seo: BlogTranslation["seo"] }>(`/v1/manage/blog/posts/${id}/translate`, { body: { from, to: loc } });
      const src = data!.translations[from]!;
      setTr({ ...r, sources: src.sources, seo: { ...src.seo, ...r.seo, canonical: undefined }, slug: latinSlug(r.title) || slugify(r.title), enabled: data!.translations[loc]?.enabled ?? true });
      slugTouched.current[loc] = false;
    }, "پیش‌نویس ترجمه آماده شد؛ بخوانید، اصلاح کنید و ذخیره کنید.");
  const addTag = () =>
    act.run(async () => {
      const name = newTag.trim();
      if (!name) return;
      const r = await api<{ id: string }>("/v1/manage/blog/tags", { body: { name: { [loc]: name }, slug: latinSlug(name) || slugify(name) } });
      setNewTag("");
      tax.reload();
      update((d) => ({ ...d, tagIds: [...d.tagIds, r.id] }));
    });
  const restore = (rev: Rev) =>
    confirm(`نسخهٔ ${rev.number} پیش‌نویس شود؟ (منتشرشده دست نمی‌خورد تا دوباره منتشر کنید)`) &&
    act.run(async () => {
      if (dirty && !confirm("تغییرهای ذخیره‌نشده از بین می‌روند. ادامه؟")) return;
      await api(`/v1/manage/blog/posts/${id}/restore`, { body: { revisionId: rev.id } });
      setData(null);
      setDirty(false);
      post.reload();
      revs.reload();
    }, "نسخه بازگردانده شد؛ برای رفتن روی سایت منتشر کنید.");

  if (post.error) return <ErrorNote error={post.error} />;
  if (!p || !data) return <Loading />;
  const conflict = act.error instanceof ApiError && act.error.code === "CONFLICT_BASE_REVISION";
  const title = data.translations.fa?.title || data.translations.en?.title || data.translations.tr?.title || "مقالهٔ بی‌عنوان";

  return (
    <>
      <div className="small" style={{ marginBlockEnd: 8 }}>
        <Link href="/blog">بلاگ</Link> / {title}
      </div>
      <PageHead title={title} sub={`${STATUS[p.status][0]} · نسخهٔ ${p.revision}${p.publishedAt ? ` · آخرین انتشار ${ago(p.publishedAt)}` : ""}${dirty ? " · تغییرهای ذخیره‌نشده" : ""}`}>
        {editable && (
          <button type="button" className="btn primary" onClick={saveAction} disabled={act.busy || !dirty} title="Ctrl+S">
            ذخیره
          </button>
        )}
        {can(me, "preview.use") && tr && (
          <button type="button" className="btn" onClick={preview} disabled={act.busy}>
            پیش‌نمایش ({LOCALE_NAME[loc]})
          </button>
        )}
      </PageHead>
      <div className="grid">
        <ErrorNote error={act.error} />
        {conflict && (
          <div className="note warn" role="alert">
            کس دیگری این مقاله را در این فاصله ذخیره کرده است. متن خود را جایی نگه دارید، صفحه را تازه کنید و دوباره اعمال کنید.
          </div>
        )}
        {act.done && (
          <div className="note ok" role="status">
            {act.done}
          </div>
        )}
        {!p.can.edit && <div className="note">این مقاله را نویسندهٔ دیگری نوشته؛ فقط می‌توانید آن را ببینید.</div>}

        <div className="blog-editor">
          <div className="stack">
            <div className="tabs" role="tablist" aria-label="زبان‌ها">
              {LOCALES.map((l) => (
                <button key={l} type="button" role="tab" aria-selected={loc === l} onClick={() => setLoc(l)}>
                  {LOCALE_NAME[l]} <span className={`badge${isLive(data.translations[l]) ? " ok" : data.translations[l] ? " warn" : ""}`}>{isLive(data.translations[l]) ? "آماده" : data.translations[l] ? "ناقص" : "ندارد"}</span>
                </button>
              ))}
            </div>

            {ai && editable && LOCALES.some((l) => data.translations[l]?.title) && (
              <div className="row" style={{ gap: 6 }}>
                <AiTranslateButton
                  small
                  label="ترجمه به چند زبان"
                  title="ترجمهٔ این مقاله با هوش مصنوعی"
                  target={{ kind: "post", id }}
                  beforeRun={thenSave}
                  onDone={(r) => {
                    if (!r.written) return;
                    setData(null);
                    post.reload();
                    revs.reload();
                  }}
                />
                <span className="small muted">ترجمه و ذخیرهٔ همهٔ زبان‌ها یکجا (در پیش‌نویس).</span>
              </div>
            )}
            {ai && editable && LOCALES.some((l) => l !== loc && data.translations[l]?.title) && (
              <div className="row" style={{ gap: 6 }}>
                <span className="small muted">پیش‌نویس ترجمه با هوش مصنوعی از:</span>
                {LOCALES.filter((l) => l !== loc && data.translations[l]?.title).map((l) => (
                  <button key={l} type="button" className="btn sm" disabled={act.busy} onClick={() => translate(l)}>
                    {LOCALE_NAME[l]}
                  </button>
                ))}
              </div>
            )}
            {ai && editable && (
              <div className="row" style={{ gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => setDrafting(true)} disabled={act.busy}>
                  ✨ نوشتن مقاله با هوش مصنوعی
                </button>
                {tr?.title.trim() && (
                  <button type="button" className="btn sm" onClick={suggest} disabled={act.busy}>
                    ✨ پیشنهاد کلمات کلیدی، برچسب و نشانی
                  </button>
                )}
              </div>
            )}
            {aiSt.data && (
              <AiDraftDialog
                open={drafting}
                onClose={() => setDrafting(false)}
                locale={loc}
                status={aiSt.data}
                onDraft={(d) => {
                  if (tr?.body.length && !confirm(`متن فعلی ${LOCALE_NAME[loc]} با پیش‌نویس هوش مصنوعی جایگزین شود؟`)) return;
                  setTr({ ...d.translation, enabled: tr?.enabled ?? true });
                  slugTouched.current[loc] = true;
                  if (d.warnings.length) alert(`این لینک‌ها خوانده نشدند:\n${d.warnings.join("\n")}`);
                }}
              />
            )}
            {sugg && <SuggestionPanel s={sugg} onApply={applySuggestion} onClose={() => setSugg(null)} />}
            {!ai && editable && aiSt.data && LOCALES.some((l) => l !== loc && data.translations[l]?.title) && (
              <div className="note warn" role="note">
                <strong>ترجمهٔ خودکار خاموش است.</strong> برای ترجمهٔ خودکار با هوش مصنوعی باید کلید API یک سرویس هوش مصنوعی (مثل DeepSeek یا Claude) در صفحهٔ <Link href="/ai">هوش مصنوعی</Link> وصل و فعال باشد. تا آن موقع می‌توانید دستی ترجمه کنید:
                <div className="row" style={{ gap: 6, marginBlockStart: 6 }}>
                  {LOCALES.filter((l) => l !== loc && data.translations[l]?.title).map((l) => (
                    <button key={l} type="button" className="btn sm" onClick={() => copyFrom(l)}>
                      ترجمهٔ دستی از {LOCALE_NAME[l]}
                    </button>
                  ))}
                </div>
                <span className="small muted">متن مبدأ کپی می‌شود تا روی همان ترجمه کنید؛ تا تیک «این زبان با انتشار روی سایت برود» را نزنید منتشر نمی‌شود.</span>
              </div>
            )}
            {!tr ? (
              <section className="card">
                <div className="card-body stack" style={{ alignItems: "start" }}>
                  <p>این مقاله هنوز به {LOCALE_NAME[loc]} نوشته نشده است. ترجمه با نشانی (slug) خودش منتشر می‌شود و موتورهای جست‌وجو نسخه‌ها را به هم وصل می‌کنند (hreflang).</p>
                  {editable && (
                    <div className="row" style={{ gap: 6 }}>
                      <button type="button" className="btn primary" onClick={() => setTr({ enabled: true })}>
                        شروع ترجمهٔ {LOCALE_NAME[loc]} (صفحهٔ خالی)
                      </button>
                      {LOCALES.filter((l) => l !== loc && data.translations[l]?.title).map((l) => (
                        <button key={l} type="button" className="btn" onClick={() => copyFrom(l)}>
                          ترجمهٔ دستی از روی {LOCALE_NAME[l]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            ) : (
              <fieldset disabled={!editable} className="stack" style={{ border: 0, padding: 0, margin: 0 }} dir={loc === "fa" ? "rtl" : "ltr"}>
                <section className="card">
                  <div className="card-body stack">
                    <label className="check">
                      <input type="checkbox" checked={tr.enabled} onChange={(e) => setTr({ enabled: e.target.checked })} />
                      این زبان با انتشار روی سایت برود
                    </label>
                    <label className="f">
                      <span>عنوان (H1)</span>
                      <input
                        className="be-title"
                        value={tr.title}
                        maxLength={200}
                        onChange={(e) => setTr({ title: e.target.value, ...(slugTouched.current[loc] ? {} : { slug: autoSlug(loc, e.target.value) }) })}
                        placeholder="عنوانی روشن که پرسش خواننده را پاسخ می‌دهد"
                      />
                    </label>
                    <label className="f">
                      <span>نشانی (slug)</span>
                      <div className="row" style={{ flexWrap: "nowrap" }}>
                        <input
                          dir="auto"
                          value={tr.slug}
                          maxLength={100}
                          onChange={(e) => {
                            slugTouched.current[loc] = true;
                            setTr({ slug: slugify(e.target.value) });
                          }}
                        />
                        <button type="button" className="btn sm" onClick={() => setTr({ slug: autoSlug(loc, tr.title) })} title="نشانی انگلیسی از عنوان (یا عنوان انگلیسی مقاله)">
                          ساخت خودکار
                        </button>
                      </div>
                      <span className="small muted" dir="ltr" style={{ textAlign: "start" }}>
                        {siteBase()}/{loc}/blog/{tr.slug || "…"}
                      </span>
                      <span className="small muted">نشانی خودکار انگلیسی ساخته می‌شود؛ هر وقت خواستید آن را برای سئو عوض کنید.</span>
                      {p.publishedRevisionId && p.slugs.some((s) => s.locale === loc && s.current && s.slug !== tr.slug) && <span className="small muted">نشانی قبلی پس از انتشار با ریدایرکت ۳۰۱ به نشانی تازه می‌رود.</span>}
                    </label>
                    <label className="f">
                      <span>
                        خلاصهٔ پاسخ‌محور ({[...tr.excerpt].length}/۶۰۰) — دو جملهٔ اول، پاسخ مستقیم به موضوع
                      </span>
                      <textarea rows={3} maxLength={600} value={tr.excerpt} onChange={(e) => setTr({ excerpt: e.target.value })} />
                    </label>
                  </div>
                </section>

                <section className="card" aria-labelledby="body-h">
                  <div className="card-head">
                    <h2 id="body-h">متن مقاله</h2>
                  </div>
                  <div className="card-body">
                    <RichEditor key={loc} blocks={tr.body} onChange={(body) => setTr({ body })} readOnly={!editable} textAlign={data.textAlign ?? "start"} />
                  </div>
                </section>

                <section className="card" aria-labelledby="kw-h">
                  <div className="card-head">
                    <h2 id="kw-h">کلمات کلیدی فرعی</h2>
                  </div>
                  <div className="card-body stack">
                    <p className="small muted">مترادف‌ها و عبارت‌های نزدیک به عبارت کلیدی اصلی (در تنظیمات سئو). در داده‌های ساختاریافته، برچسب‌های مقاله و بررسی سئو به کار می‌روند.</p>
                    <Lines values={tr.keywords ?? []} onChange={(keywords) => setTr({ keywords })} max={80} limit={15} label="کلمه" />
                  </div>
                </section>

                <section className="card" aria-labelledby="tk-h">
                  <div className="card-head">
                    <h2 id="tk-h">نکته‌های کلیدی (TL;DR)</h2>
                  </div>
                  <div className="card-body">
                    <Lines values={tr.keyTakeaways} onChange={(keyTakeaways) => setTr({ keyTakeaways })} max={300} limit={10} label="نکته" />
                  </div>
                </section>

                <section className="card" aria-labelledby="faq-h">
                  <div className="card-head">
                    <h2 id="faq-h">پرسش‌های متداول (FAQ schema)</h2>
                  </div>
                  <div className="card-body stack">
                    {tr.faq.map((f, i) => (
                      <div key={i} className="be-block">
                        <input aria-label={`پرسش ${i + 1}`} placeholder="پرسش" maxLength={300} value={f.q} onChange={(e) => setTr({ faq: tr.faq.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
                        <textarea aria-label={`پاسخ ${i + 1}`} placeholder="پاسخ کوتاه و دقیق" rows={2} maxLength={2000} value={f.a} onChange={(e) => setTr({ faq: tr.faq.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
                        <button type="button" className="btn sm ghost" style={{ justifySelf: "start" }} onClick={() => setTr({ faq: tr.faq.filter((_, j) => j !== i) })}>
                          حذف پرسش
                        </button>
                      </div>
                    ))}
                    {tr.faq.length < 20 && (
                      <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={() => setTr({ faq: [...tr.faq, { q: "", a: "" } as BlogFaq] })}>
                        + پرسش
                      </button>
                    )}
                  </div>
                </section>

                <section className="card" aria-labelledby="src-h">
                  <div className="card-head">
                    <h2 id="src-h">منابع</h2>
                  </div>
                  <div className="card-body stack">
                    {tr.sources.map((s, i) => (
                      <div key={i} className="row" style={{ flexWrap: "nowrap" }}>
                        <input aria-label={`عنوان منبع ${i + 1}`} placeholder="عنوان (مثلاً استاندارد ISO 15378)" maxLength={300} value={s.title} onChange={(e) => setTr({ sources: tr.sources.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                        <input aria-label={`نشانی منبع ${i + 1}`} dir="ltr" placeholder="https://…" maxLength={500} value={s.url} onChange={(e) => setTr({ sources: tr.sources.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)) })} />
                        <button type="button" className="btn sm ghost" onClick={() => setTr({ sources: tr.sources.filter((_, j) => j !== i) })} aria-label={`حذف منبع ${i + 1}`}>
                          ×
                        </button>
                      </div>
                    ))}
                    {tr.sources.length < 30 && (
                      <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={() => setTr({ sources: [...tr.sources, { title: "", url: "" } as BlogSource] })}>
                        + منبع
                      </button>
                    )}
                  </div>
                </section>
              </fieldset>
            )}
          </div>

          <aside className="stack">
            <section className="card" aria-labelledby="pub-h">
              <div className="card-head">
                <h2 id="pub-h">انتشار</h2>
                <span className={`badge ${STATUS[p.status][1]}`}>{STATUS[p.status][0]}</span>
              </div>
              <div className="card-body stack">
                <dl className="ov-dl small">
                  <div>
                    <dt>نخستین انتشار</dt>
                    <dd>{when(p.firstPublishedAt)}</dd>
                  </div>
                  <div>
                    <dt>آخرین انتشار</dt>
                    <dd>{when(p.publishedAt)}</dd>
                  </div>
                  {p.scheduledAt && (
                    <div>
                      <dt>زمان‌بندی</dt>
                      <dd>{when(p.scheduledAt)}</dd>
                    </div>
                  )}
                  <div>
                    <dt>زبان‌های آماده</dt>
                    <dd>{LOCALES.filter((l) => isLive(data.translations[l])).map((l) => LOCALE_NAME[l]).join("، ") || "—"}</dd>
                  </div>
                </dl>
                {Object.keys(p.links).length > 0 && (
                  <div className="stack" style={{ gap: 4 }}>
                    <span className="small muted">نشانی روی سایت</span>
                    {LOCALES.filter((l) => p.links[l]).map((l) => (
                      <div key={l} className="row" style={{ flexWrap: "nowrap", gap: 6 }}>
                        <a href={p.links[l]} target="_blank" rel="noopener" dir="ltr" className="small" style={{ overflowWrap: "anywhere", flex: 1 }}>
                          {LOCALE_NAME[l]}: {decodeURI(p.links[l]!)}
                        </a>
                        <button type="button" className="btn sm ghost" onClick={() => void navigator.clipboard?.writeText(p.links[l]!)} aria-label={`کپی نشانی ${LOCALE_NAME[l]}`}>
                          کپی
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {p.can.publish ? (
                  <>
                    <button type="button" className="btn primary" disabled={act.busy || p.status === "archived"} onClick={() => call("/publish", {}, "منتشر شد؛ سایت تا چند ثانیهٔ دیگر به‌روز می‌شود. نشانی مقاله در همین کارت «انتشار» آمده است.")}>
                      {p.publishedRevisionId ? "انتشار تغییرها" : "انتشار"}
                    </button>
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <input type="datetime-local" aria-label="زمان انتشار" value={at} onChange={(e) => setAt(e.target.value)} dir="ltr" />
                      <button type="button" className="btn" disabled={act.busy || p.status === "archived"} onClick={() => call("/publish", { at: new Date(at).toISOString() }, "زمان‌بندی شد.")}>
                        زمان‌بندی
                      </button>
                    </div>
                    {p.publishedRevisionId && (
                      <button type="button" className="btn danger" disabled={act.busy} onClick={() => confirm("مقاله از سایت برداشته شود؟ نشانی‌هایش 404 می‌شوند.") && call("/unpublish", {}, "از سایت برداشته شد.")}>
                        برداشتن از سایت
                      </button>
                    )}
                  </>
                ) : (
                  editable &&
                  p.status !== "review" && (
                    <button type="button" className="btn primary" disabled={act.busy} onClick={() => call("/submit", {}, "برای بازبینی فرستاده شد.")}>
                      ارسال برای بازبینی
                    </button>
                  )
                )}
                {p.can.delete && p.status !== "archived" && (
                  <button
                    type="button"
                    className="btn ghost danger"
                    disabled={act.busy}
                    onClick={() =>
                      confirm("مقاله بایگانی شود؟ از سایت و فهرست برداشته می‌شود؛ نسخه‌ها می‌مانند.") &&
                      act.run(async () => {
                        await api(`/v1/manage/blog/posts/${id}`, { method: "DELETE" });
                        router.push("/blog");
                      })
                    }
                  >
                    بایگانی
                  </button>
                )}
              </div>
            </section>

            <SeoPanel data={data} locale={loc} />

            {tr && (
              <fieldset disabled={!editable} className="card" style={{ padding: 0, margin: 0 }}>
                <legend className="sr-only">تنظیمات سئو</legend>
                <div className="card-head">
                  <h2>تنظیمات سئو ({LOCALE_NAME[loc]})</h2>
                </div>
                <div className="card-body stack">
                  <label className="f">
                    <span>عنوان سئو ({[...(tr.seo.title ?? "")].length}/۶۰؛ خالی = عنوان مقاله)</span>
                    <input value={tr.seo.title ?? ""} maxLength={120} onChange={(e) => setTr({ seo: { ...tr.seo, title: e.target.value } })} />
                  </label>
                  <label className="f">
                    <span>توضیح متا ({[...(tr.seo.description ?? "")].length}/۱۶۰؛ خالی = خلاصه)</span>
                    <textarea rows={3} maxLength={320} value={tr.seo.description ?? ""} onChange={(e) => setTr({ seo: { ...tr.seo, description: e.target.value } })} />
                  </label>
                  <label className="f">
                    <span>عبارت کلیدی اصلی</span>
                    <input value={tr.seo.keyphrase ?? ""} maxLength={100} onChange={(e) => setTr({ seo: { ...tr.seo, keyphrase: e.target.value } })} />
                  </label>
                  <label className="f">
                    <span>canonical (فقط اگر نسخهٔ اصلی جای دیگری است)</span>
                    <input dir="ltr" value={tr.seo.canonical ?? ""} maxLength={500} placeholder="https://…" onChange={(e) => setTr({ seo: { ...tr.seo, canonical: e.target.value } })} />
                  </label>
                  <label className="check">
                    <input type="checkbox" checked={!!tr.seo.noindex} onChange={(e) => setTr({ seo: { ...tr.seo, noindex: e.target.checked } })} />
                    از نتایج جست‌وجو پنهان بماند (noindex)
                  </label>
                  <ImagePick label="تصویر اشتراک‌گذاری (اختیاری؛ پیش‌فرض: تصویر شاخص)" value={tr.seo.ogImage ?? null} onChange={(v) => setTr({ seo: { ...tr.seo, ogImage: v } })} />
                </div>
              </fieldset>
            )}

            <fieldset disabled={!editable} className="card" style={{ padding: 0, margin: 0 }}>
              <legend className="sr-only">دسته‌بندی و ارتباط‌ها</legend>
              <div className="card-head">
                <h2>دسته‌بندی و ارتباط‌ها</h2>
              </div>
              <div className="card-body stack">
                <CoverEditor cover={data.cover} views={data.coverViews ?? {}} onChange={(cover, coverViews) => update((d) => ({ ...d, cover, coverViews }))} />
                {aiSt.data?.image ? (
                  <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={makeCover} disabled={act.busy}>
                    {act.busy ? "…" : "✨ ساخت تصویر شاخص با هوش مصنوعی"}
                  </button>
                ) : (
                  aiSt.data && <span className="small muted">برای ساخت تصویر شاخص با هوش مصنوعی، کلید تصویر را در صفحهٔ <Link href="/ai">هوش مصنوعی</Link> وارد کنید.</span>
                )}
                <label className="f">
                  <span>چینش متن این مقاله</span>
                  <select
                    value={data.textAlign ?? ""}
                    onChange={(e) =>
                      update((d) => ({ ...d, textAlign: (e.target.value || undefined) as "start" | "justify" | undefined }))
                    }
                  >
                    <option value="">مثل تنظیم مجله</option>
                    <option value="start">راست‌چین</option>
                    <option value="justify">تراز دو طرف (justify)</option>
                  </select>
                  <span className="small muted">هر بلوک می‌تواند چینش خودش را داشته باشد (منوی «چینش» بالای بلوک).</span>
                </label>
                <label className="f">
                  <span>دسته</span>
                  <select value={data.categoryId ?? ""} onChange={(e) => update((d) => ({ ...d, categoryId: e.target.value || null }))}>
                    <option value="">—</option>
                    {tax.data?.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {nm(c.name)}
                      </option>
                    ))}
                  </select>
                </label>
                {can(me, "blog.manage") &&
                  (newCat === null ? (
                    <button type="button" className="btn sm" style={{ justifySelf: "start" }} onClick={() => setNewCat("")}>
                      + دستهٔ تازه
                    </button>
                  ) : (
                    <div className="row" style={{ flexWrap: "nowrap" }}>
                      <input aria-label="نام دستهٔ تازه" placeholder={`نام دسته (${LOCALE_NAME[loc]})`} value={newCat} maxLength={80} autoFocus onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), void addCategory())} />
                      <button type="button" className="btn sm primary" onClick={addCategory} disabled={!newCat.trim() || act.busy}>
                        ساختن
                      </button>
                      <button type="button" className="btn sm ghost" onClick={() => setNewCat(null)}>
                        انصراف
                      </button>
                    </div>
                  ))}
                <label className="f">
                  <span>نویسنده</span>
                  <select value={data.authorId ?? ""} onChange={(e) => update((d) => ({ ...d, authorId: e.target.value || null }))}>
                    <option value="">—</option>
                    {tax.data?.authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {nm(a.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="f">
                  <span>بازبین فنی (اختیاری)</span>
                  <select value={data.reviewerId ?? ""} onChange={(e) => update((d) => ({ ...d, reviewerId: e.target.value || null }))}>
                    <option value="">—</option>
                    {tax.data?.authors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {nm(a.name)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="stack" style={{ gap: 4 }}>
                  <span className="small muted">برچسب‌ها</span>
                  <div className="row" style={{ gap: 6 }}>
                    {tax.data?.tags.map((t) => (
                      <label key={t.id} className="check small">
                        <input type="checkbox" checked={data.tagIds.includes(t.id)} onChange={(e) => update((d) => ({ ...d, tagIds: e.target.checked ? [...d.tagIds, t.id] : d.tagIds.filter((x) => x !== t.id) }))} />
                        {nm(t.name)}
                      </label>
                    ))}
                  </div>
                  <div className="row" style={{ flexWrap: "nowrap" }}>
                    <input aria-label="برچسب تازه" placeholder="برچسب تازه" value={newTag} maxLength={60} onChange={(e) => setNewTag(e.target.value)} />
                    <button type="button" className="btn sm" onClick={addTag} disabled={!newTag.trim()}>
                      افزودن
                    </button>
                  </div>
                </div>
                <div className="stack" style={{ gap: 4 }}>
                  <span className="small muted">محصولات مرتبط (پایان مقاله)</span>
                  {BLOG_PRODUCTS.map((k) => (
                    <label key={k} className="check small">
                      <input type="checkbox" checked={data.products.includes(k)} onChange={(e) => update((d) => ({ ...d, products: e.target.checked ? [...d.products, k] : d.products.filter((x) => x !== k) }))} />
                      {PRODUCT_NAME[k]}
                    </label>
                  ))}
                </div>
                <label className="f">
                  <span>مقاله‌های مرتبط (تا ۶؛ بقیه خودکار از همین دسته)</span>
                  <select
                    multiple
                    size={5}
                    value={data.relatedIds}
                    onChange={(e) => update((d) => ({ ...d, relatedIds: Array.from(e.target.selectedOptions, (o) => o.value).slice(0, 6) }))}
                  >
                    {(others.data ?? [])
                      .filter((o) => o.id !== id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.titles.fa || o.titles.en || o.titles.tr}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="check">
                  <input type="checkbox" checked={data.featured} onChange={(e) => update((d) => ({ ...d, featured: e.target.checked }))} />
                  مقالهٔ ویژه
                </label>
                <label className="check">
                  <input type="checkbox" checked={data.commentsOpen !== false} onChange={(e) => update((d) => ({ ...d, commentsOpen: e.target.checked }))} />
                  دیدگاه‌ها برای این مقاله باز باشد
                </label>
                <label className="check">
                  <input type="checkbox" checked={!!data.notifySubscribers} disabled={!!p.firstPublishedAt} onChange={(e) => update((d) => ({ ...d, notifySubscribers: e.target.checked }))} />
                  با نخستین انتشار، برای مشترکان خبرنامه ایمیل شود
                </label>
              </div>
            </fieldset>

            <section className="card" aria-labelledby="rev-h">
              <div className="card-head">
                <h2 id="rev-h">تاریخچهٔ نسخه‌ها</h2>
              </div>
              {!revs.data ? (
                <div className="card-body">
                  <Loading rows={3} />
                </div>
              ) : (
                <ul className="card-body stack small" style={{ listStyle: "none", margin: 0, maxBlockSize: 320, overflow: "auto" }}>
                  {revs.data.map((r) => (
                    <li key={r.id} className="row" style={{ justifyContent: "space-between" }}>
                      <span>
                        #{r.number} · {r.author ?? "سیستم"} · {ago(r.createdAt)}
                        {r.published && <span className="badge ok"> روی سایت</span>}
                        {r.draft && <span className="badge"> پیش‌نویس</span>}
                        {r.note && <span className="muted"> — {r.note}</span>}
                      </span>
                      {p.can.publish && !r.draft && (
                        <button type="button" className="btn sm ghost" onClick={() => restore(r)}>
                          بازگردانی
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>
        </div>
      </div>
    </>
  );
}
