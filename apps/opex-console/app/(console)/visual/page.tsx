"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FilePlus, GearSix, BookmarkSimple, Buildings, ChartBar, Flag, Images, Quotes, Table, Tabs, VideoCamera, ClockCounterClockwise, ArrowClockwise, ArrowCounterClockwise, ArrowDown, ArrowUp, Copy, DesktopTower, DeviceMobile, DeviceTablet, DotsSixVertical, Eye, EyeSlash, Plus, Question, Rows, TextAa, Image as ImageIcon, Megaphone, ListChecks, ArrowsVertical, Trash, UploadSimple, PaintBrush, Cube } from "@phosphor-icons/react";
import { BLOCK_FIELDS, BLOCK_KINDS, BLOCK_PROPS, editableLeaves, readTextStyles, textStylePath, textStyleRule, type FontSettings, type TextStyle, fieldAt, getAt, isBlockKind, isLockedPath, LANDING_KEY, LANDING_SECTIONS, landingsOf, newBlock, newLanding, PAGE_LAYOUTS, SECTION_ENTRY, setAt, slugProblem, type BlockKind, type Field, type GroupField, type LandingPage, type LayoutSection, type PageLayoutDef } from "@arapoush/schema";
import { AiTranslateButton, type TranslateTarget } from "@/components/AiTranslate";
import { api, ApiError } from "@/lib/api";
import { can, canWrite, useMe } from "@/lib/hooks";
import { num, when } from "@/lib/fa";
import { FieldEditor } from "@/components/FieldEditor";
import { MediaLibrary, assetUrl, type Asset } from "@/components/MediaLibrary";
import { Dialog, ErrorNote, Loading } from "@/components/ui";
import { PublishReview } from "@/components/publish/PublishReview";
import { HistoryPanel } from "@/components/publish/HistoryPanel";
import { useFeedback } from "@/components/ux/Feedback";
import { ShortcutHelp, type Shortcut } from "@/components/ux/ShortcutHelp";
import { SectionLookEditor, lookBadges, type Device } from "@/components/visual/SectionLookEditor";
import { AddSection, type OtherPage } from "@/components/visual/AddSection";
import { libraryId, useLibrary, useNotes } from "@/lib/useLibrary";
import { SectionNotes } from "@/components/visual/SectionNotes";
import { NewLandingPage, type NewLanding } from "@/components/visual/NewLandingPage";
import { TextStyleEditor, type TextFocus } from "@/components/visual/TextStyleEditor";

type Doc = { schema: GroupField; data: Record<string, unknown>; rev: string | null; published: string | null; draft: string | null };
/** `layout`: pages whose sections can be ordered, hidden, restyled and mixed with blocks (PAGE_LAYOUTS). */
type PageDef = { key: string; label: string; type: string; entries: string[]; layout?: keyof typeof PAGE_LAYOUTS; landing?: { id: string; slug: string } };

/** A landing page (phase 8) as an editor page: its sections live in `page.landings` → pages[id]. */
const landingDef = (p: LandingPage): PageDef => ({ key: `landing:${p.id}`, label: p.title?.fa || p.hero?.heading?.fa || p.slug, type: LANDING_KEY, entries: [LANDING_KEY, "global.site"], landing: { id: p.id, slug: p.slug } });
/** Where a page keeps its sections and which of them are built in. */
function layoutDef(page: PageDef): PageLayoutDef | null {
  if (page.landing) {
    const at = `/pages[id=${page.landing.id}]`;
    return { entry: LANDING_KEY, path: `${at}/layout/sections`, sections: { ...LANDING_SECTIONS, hero: { ...LANDING_SECTIONS.hero, paths: [`${at}/hero`] } } };
  }
  return page.layout ? PAGE_LAYOUTS[page.layout] : null;
}
/** The page's own settings in the inspector: address, publishing, languages and search fields. */
const LANDING_SETTINGS = ["slug", "enabled", "locales", "title", "description", "image", "noindex"];

const PAGES: PageDef[] = [
  { key: "home", label: "صفحهٔ اصلی", type: "page.home.layout", entries: ["page.home.layout", ...Object.values(SECTION_ENTRY), "global.site"], layout: "home" },
  { key: "tube", label: "تیوب چندلایه", type: "product.tube.page", entries: ["product.tube.page", "product.tube.catalogue", "global.site"], layout: "tube" },
  { key: "eff", label: "تیوب قرص جوشان", type: "product.effervescent.page", entries: ["product.effervescent.page", "page.home.certifications", "global.site"], layout: "eff" },
  { key: "printing", label: "چاپ", type: "page.printing", entries: ["page.printing", "global.site"], layout: "printing" },
  { key: "about", label: "درباره آراپوش", type: "page.about", entries: ["page.about", "global.site"], layout: "about" },
  { key: "applications", label: "کاربردها", type: "page.applications", entries: ["page.applications", "product.tube.catalogue", "page.printing", "global.site"], layout: "applications" },
  { key: "blog", label: "مجله", type: "page.blog", entries: ["page.blog", "global.site"], layout: "blog" },
  { key: "contact", label: "تماس", type: "page.contact", entries: ["page.contact", "global.site"], layout: "contact" },
];
const STYLE_LABEL: Record<string, string> = { media: "تصویر تمام‌عرض", compact: "کوتاه", viewerStart: "نمایشگر اول", viewerEnd: "گزینه‌ها اول", grid: "شبکه", rail: "ردیف لغزان", split: "کنار هم", stacked: "زیر هم" };
const BLOCKS: Record<BlockKind, { label: string; text: string; icon: typeof Rows }> = {
  richText: { label: "متن", text: "عنوان و چند پاراگراف", icon: TextAa },
  imageText: { label: "تصویر و متن", text: "تصویر کنار متن، با دکمهٔ دلخواه", icon: ImageIcon },
  cta: { label: "دعوت به اقدام", text: "یک پیام کوتاه با دکمه", icon: Megaphone },
  faq: { label: "پرسش‌های پرتکرار", text: "پرسش و پاسخ تاشو (برای گوگل هم)", icon: Question },
  form: { label: "فرم", text: "یکی از فرم‌های OPEX", icon: ListChecks },
  spacer: { label: "فاصله", text: "فضای خالی بین بخش‌ها", icon: ArrowsVertical },
  product3d: { label: "محصول سه‌بعدی", text: "مدل سه‌بعدی از استودیو، عکس صنعتی یا هر دو", icon: Cube },
  gallery: { label: "گالری تصویر", text: "شبکهٔ عکس با زیرنویس، ۲ تا ۴ ستون", icon: Images },
  stats: { label: "آمار و ارقام", text: "عددهای کلیدی با توضیح کوتاه", icon: ChartBar },
  logos: { label: "لوگوها", text: "لوگوی مشتریان یا همکاران، با پیوند دلخواه", icon: Buildings },
  testimonial: { label: "نظر مشتری", text: "نقل‌قول با نام، سمت و عکس", icon: Quotes },
  video: { label: "ویدیو", text: "ویدیوی خود سایت با تصویر پیش‌نمایش", icon: VideoCamera },
  tabs: { label: "تب‌ها", text: "چند متن کوتاه پشت چند زبانه", icon: Tabs },
  compare: { label: "جدول مقایسه", text: "ستون‌ها و ردیف‌های مقایسه", icon: Table },
  timeline: { label: "خط زمانی", text: "رویدادها به ترتیب سال", icon: Flag },
};
const WIDTHS = [
  { w: 390, icon: DeviceMobile, label: "موبایل" },
  { w: 768, icon: DeviceTablet, label: "تبلت" },
  { w: 1440, icon: DesktopTower, label: "دسکتاپ" },
] as const;
const VISUAL_SHORTCUTS: Shortcut[] = [
  { keys: ["Ctrl+Z"], label: "واگرد" },
  { keys: ["Ctrl+Y", "Ctrl+Shift+Z"], label: "انجام دوباره" },
  { keys: ["Enter"], label: "پایان ویرایش متن روی صفحه (ذخیره)" },
  { keys: ["Esc"], label: "لغو ویرایش متن" },
  { keys: ["Ctrl+کلیک"], label: "باز کردن پیوند در حالت ویرایش" },
  { keys: ["?"], label: "همین فهرست" },
];
/** A readable name for each entry a page reads (review before publishing, history). */
function entryLabel(key: string, page: PageDef): string {
  if (key === "global.site") return "سربرگ، پانویس و تنظیمات سایت";
  if (key === LANDING_KEY) return "صفحه‌های فرود (همه با هم منتشر می‌شوند)";
  const L = layoutDef(page);
  if (L && key === L.entry) return Object.values(L.sections).some((s) => s.entry === key) ? "محتوا و چیدمان صفحه" : "چیدمان و بلوک‌های صفحه";
  const section = L ? Object.values(L.sections).find((s) => s.entry === key) : undefined;
  return section?.label ?? PAGES.find((p) => p.type === key)?.label ?? key;
}
/** Persian and Arabic digits as Latin ones. */
const toLatin = (s: string) => s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const sameDoc = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** Section paths the page updates live (the effervescent 3D stage, E6): saving them does not reload the frame. */
const LIVE_PATHS = ["/data/stage"];

/**
 * Visual editor (P12): the real page in a frame. Click text to edit it in place, click an image to
 * replace it, pick a section to edit its fields; on the home page, add, order, hide and remove
 * sections. Changes save as drafts on their own; "Publish" makes them live.
 */
export default function Visual() {
  const me = useMe();
  const edit = canWrite(me);
  const [page, setPage] = useState<PageDef>(PAGES[0]!);
  const [locale, setLocale] = useState<"fa" | "en" | "tr">("fa");
  // Landing pages (phase 8) join the page list; `?page=landing:<id>` opens one.
  const [landings, setLandings] = useState<LandingPage[]>([]);
  const loadLandings = useCallback(async () => {
    try {
      const r = await api<{ draft: { data: Record<string, unknown> } | null }>(`/v1/manage/entries/${LANDING_KEY}`);
      const list = landingsOf(r.draft?.data);
      setLandings(list);
      return list;
    } catch {
      return [];
    }
  }, []);
  useEffect(() => {
    const k = new URLSearchParams(window.location.search).get("page");
    const p = PAGES.find((x) => x.key === k);
    if (p) setPage(p);
    void loadLandings().then((list) => {
      const l = list.find((x) => `landing:${x.id}` === k);
      if (l) setPage(landingDef(l));
    });
  }, [loadLandings]);
  const allPages = useMemo(() => [...PAGES, ...landings.map(landingDef)], [landings]);
  const [width, setWidth] = useState<number>(1440);
  const [docs, setDocs] = useState<Record<string, Doc> | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [selected, setSelected] = useState<{ section: string | null; entry: string; paths?: string[]; title?: string } | null>(null);
  const [adding, setAdding] = useState<number | null>(null);
  const [picking, setPicking] = useState<{ entry: string; path: string } | null>(null);
  /** Why a clicked image cannot be replaced here (a 3D render, or a locked field). */
  const [notice, setNotice] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [review, setReview] = useState(false);
  const [history, setHistory] = useState(false);
  const { toast } = useFeedback();
  const [past, setPast] = useState<Record<string, Doc>[]>([]);
  const [future, setFuture] = useState<Record<string, Doc>[]>([]);
  const frame = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const siteOrigin = useMemo(() => (url ? new URL(url).origin : ""), [url]);

  // Load every entry of the page (drafts) and a signed edit-mode preview link.
  const loadId = useRef(0);
  const load = useCallback(async () => {
    const id = ++loadId.current;
    setError(null);
    try {
      const list = await Promise.all(page.entries.map((k) => api<{ entry: { draft_revision_id: string | null; published_revision_id: string | null }; schema: GroupField; draft: { id: string; data: Record<string, unknown> } | null }>(`/v1/manage/entries/${encodeURIComponent(k)}`).then((v) => [k, { schema: v.schema, data: v.draft?.data ?? {}, rev: v.draft?.id ?? null, published: v.entry.published_revision_id, draft: v.entry.draft_revision_id }] as const)));
      if (id !== loadId.current) return;
      setDocs(Object.fromEntries(list));
      const link = await api<{ url: string }>("/v1/manage/preview", { body: { type: page.type, locale, ...(page.landing ? { slug: page.landing.slug } : {}) } });
      const u = new URL(link.url);
      u.searchParams.set("edit", "1");
      if (id === loadId.current) setUrl(u.toString());
    } catch (e) {
      if (id === loadId.current) setError(e as ApiError);
    }
  }, [page, locale]);
  useEffect(() => {
    setDocs(null);
    setSelected(null);
    setPast([]);
    setFuture([]);
    load();
  }, [load]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScale(Math.min(1, (el.clientWidth - 24) / width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [width]);

  const send = useCallback((m: Record<string, unknown>) => siteOrigin && frame.current?.contentWindow?.postMessage({ source: "opex-console", ...m }, siteOrigin), [siteOrigin]);
  // The page marks what it can edit from these: each entry's data, and its editable text, number and
  // image fields (locked ones only for super admins).
  const unlocked = me?.role === "super_admin";
  const sendContent = useCallback(
    () =>
      docs &&
      send({
        type: "content",
        locale,
        entries: Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, d.data])),
        fields: Object.fromEntries(Object.entries(docs).map(([k, d]) => [k, editableLeaves(d.schema, d.data, locale, { unlocked })])),
      }),
    [docs, locale, send, unlocked],
  );
  const reloadFrame = () => setNonce((n) => n + 1);

  // Phase 7: someone else saving this page's drafts meanwhile. Checked every 45 s while the tab is
  // visible; a newer draft than ours names its author (revision list), so nobody overwrites the other.
  const [stale, setStale] = useState<string | null>(null);
  useEffect(() => setStale(null), [docs === null]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!docs) return;
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible" || stale) return;
      for (const k of page.entries) {
        try {
          const v = await api<{ entry: { draft_revision_id: string | null } }>(`/v1/manage/entries/${encodeURIComponent(k)}`);
          const mine = docsRef.current?.[k]?.draft;
          if (v.entry.draft_revision_id && mine && v.entry.draft_revision_id !== mine) {
            const revs = await api<{ id: string; author: string | null }[]>(`/v1/manage/entries/${encodeURIComponent(k)}/revisions`).catch(() => []);
            const who = revs.find((r) => r.id === v.entry.draft_revision_id)?.author;
            if (who && who === me?.display) continue;
            setStale(who ?? "کاربر دیگری");
            return;
          }
        } catch {
          /* offline or signed out: the next save says so */
        }
      }
    }, 45_000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docs === null, page, stale]);

  // Saving: text edits as field operations (PATCH), structure as whole drafts (PUT).
  const docsRef = useRef(docs);
  docsRef.current = docs;
  const pending = useRef<Record<string, { path: string; value: unknown }[]>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = useCallback(async () => {
    const work = pending.current;
    pending.current = {};
    if (!Object.keys(work).length) return;
    setStatus("saving");
    try {
      for (const [key, ops] of Object.entries(work)) {
        const d = docsRef.current![key]!;
        const r = await api<{ revision: { id: string } }>(`/v1/manage/entries/${encodeURIComponent(key)}`, { method: "PATCH", body: { base_revision_id: d.rev, ops } });
        setDocs((s) => (s ? { ...s, [key]: { ...s[key]!, rev: r.revision.id, draft: r.revision.id } } : s));
        docsRef.current = docsRef.current && { ...docsRef.current, [key]: { ...docsRef.current[key]!, rev: r.revision.id, draft: r.revision.id } };
      }
      setStatus("saved");
    } catch (e) {
      setError(e as ApiError);
      setStatus("error");
    }
  }, []);
  const queue = (key: string, path: string, value: unknown) => {
    pending.current[key] = [...(pending.current[key] ?? []).filter((o) => o.path !== path), { path, value }];
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 1200);
  };
  const saveWhole = async (key: string, data: Record<string, unknown>, reload = true) => {
    await flush();
    setStatus("saving");
    try {
      const d = docsRef.current![key]!;
      const r = await api<{ revision: { id: string } }>(`/v1/manage/entries/${encodeURIComponent(key)}`, { method: "PUT", body: { data, base_revision_id: d.rev } });
      setDocs((s) => (s ? { ...s, [key]: { ...s[key]!, data, rev: r.revision.id, draft: r.revision.id } } : s));
      setStatus("saved");
      if (reload) reloadFrame();
    } catch (e) {
      setError(e as ApiError);
      setStatus("error");
    }
  };
  // One undo step per field being typed into (the frame reports every keystroke).
  const lastText = useRef<string | null>(null);
  const snapshot = () => {
    if (!docs) return;
    setPast((p) => [...p.slice(-49), docs]);
    setFuture([]);
  };
  /** `live`: the page already shows the change (3D stage sliders, E6), so the frame is not reloaded. */
  const change = (key: string, data: Record<string, unknown>, how: "text" | "whole" | "live", path?: string, value?: unknown) => {
    if (docs && sameDoc(docs[key]?.data, data)) return;
    const step = how === "text" ? `${key}${path}` : null;
    if (!step || step !== lastText.current) snapshot();
    lastText.current = step;
    setDocs((s) => (s ? { ...s, [key]: { ...s[key]!, data } } : s));
    if (how === "text") queue(key, path!, value);
    else saveWhole(key, data, how === "whole");
  };
  // Undo / redo restore whole entries (saved as drafts).
  const restore = async (target: Record<string, Doc>, from: Record<string, Doc>) => {
    for (const k of Object.keys(target)) if (!sameDoc(target[k]!.data, from[k]?.data)) await saveWhole(k, target[k]!.data, false);
    setDocs((s) => (s ? Object.fromEntries(Object.entries(s).map(([k, d]) => [k, { ...d, data: target[k]?.data ?? d.data }])) : s));
    reloadFrame();
  };
  const undo = () => {
    lastText.current = null;
    const prev = past[past.length - 1];
    if (!prev || !docs) return;
    setPast(past.slice(0, -1));
    setFuture([docs, ...future]);
    restore(prev, docs);
  };
  const redo = () => {
    const next = future[0];
    if (!next || !docs) return;
    setFuture(future.slice(1));
    setPast([...past, docs]);
    restore(next, docs);
  };

  // Messages from the page in the frame.
  useEffect(() => {
    const h = (e: MessageEvent) => {
      if (e.origin !== siteOrigin || e.source !== frame.current?.contentWindow || e.data?.source !== "opex-site") return;
      const m = e.data as { type: string; entry?: string; path?: string; value?: string; section?: string | null; action?: string; target?: string; after?: boolean };
      if (m.type === "ready") {
        sendContent();
        send({ type: "text-styles", css: textStyleCss });
      } else if (m.type === "text-focus" && m.entry && m.path) {
        const f = e.data as TextFocus & { path: string };
        setTextSel({ ...f, path: textStylePath(f.path) });
      }
      else if (m.type === "select" && m.entry) setSelected({ section: m.section ?? null, entry: m.entry });
      else if (m.type === "section-action" && m.section && m.action) sectionAction(m.section, m.action);
      else if (m.type === "section-move" && m.section && m.target && edit) {
        // Dragged on the page (phase 5): before or after the section it was dropped on.
        const from = sections.findIndex((x) => x.id === m.section);
        const at = sections.findIndex((x) => x.id === m.target);
        if (from >= 0 && at >= 0) {
          const to = (m.after ? at + 1 : at) - (from < at ? 1 : 0);
          if (to !== from) move(from, to);
        }
      }
      else if (m.type === "edit" && m.entry && m.path !== undefined && docs?.[m.entry] && edit) {
        const d = docs[m.entry]!;
        if (isLockedPath(d.schema, m.path) && !unlocked) return setNotice("این متن قفل است و فقط مدیر ارشد می‌تواند آن را عوض کند.");
        // A number is typed as text on the page (often in Persian digits): saved as a number.
        let value: unknown = m.value;
        if (fieldAt(d.schema, m.path)?.kind === "number") {
          value = Number(toLatin(String(m.value ?? "")).replace(/[,٬\s]/g, ""));
          if (!Number.isFinite(value)) return setNotice("اینجا فقط عدد پذیرفته می‌شود.");
        }
        try {
          change(m.entry, setAt(d.data, m.path, value), "text", m.path, value);
        } catch {
          /* path outside the draft shape: ignore */
        }
      } else if (m.type === "pick-image" && m.entry && m.path && edit) {
        const d = docs?.[m.entry];
        // Rendered and other locked images are made by the system (the 3D renderer): not replaced by hand.
        if (d && m.path !== "/" && isLockedPath(d.schema, m.path) && me?.role !== "super_admin") setNotice("این تصویر قفل است و فقط مدیر ارشد می‌تواند آن را عوض کند.");
        else if (d && m.entry === "product.effervescent.page" && /^\/data\/(sizes|caps\/variants)\[[^\]]+\]\/(render|image)$/.test(m.path)) setNotice("این تصویر از مدل سه‌بعدی خود سایت رندر می‌شود و با تغییر سایز، طرح چاپ یا قطعات خودکار ساخته می‌شود؛ دستی عوض نمی‌شود.");
        else setPicking({ entry: m.entry, path: m.path === "/" ? "" : m.path });
      }
    };
    window.addEventListener("message", h);
    return () => window.removeEventListener("message", h);
  });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || (e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const L = layoutDef(page);
  const layout = L ? docs?.[L.entry] : undefined;
  const sections = ((L && layout ? getAt(layout.data, L.path) : undefined) as LayoutSection[] | undefined) ?? [];
  const setSections = (next: LayoutSection[]) => L && layout && change(L.entry, setAt(layout.data, L.path, next), "whole");
  const sectionDef = (type: string) => L?.sections[type];
  const move = (i: number, j: number) => {
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    const [it] = next.splice(i, 1);
    next.splice(j, 0, it!);
    setSections(next);
  };
  /** Puts a block at `at`: a new one, a saved one or a copy from another page (phase 4). */
  const insertBlock = (block: Pick<LayoutSection, "type" | "props" | "look">, at: number) => {
    const kind = block.type;
    let n = 1;
    while (sections.some((s) => s.id === `${kind}-${n}`)) n++;
    const id = `${kind}-${n}`;
    const next = [...sections];
    next.splice(at, 0, { id, type: kind, enabled: true, ...(block.props ? { props: block.props } : {}), ...(block.look ? { look: block.look } : {}) });
    setSections(next);
    setSelected({ section: id, entry: L!.entry });
    setAdding(null);
  };
  const addBlock = (kind: BlockKind, at: number) => insertBlock(newBlock(kind, kind), at);
  const library = useLibrary();
  // Phase 7: comments on sections, publish requests from people who may not publish.
  const notesApi = useNotes();
  const pageNotes = (notesApi.notes ?? []).filter((n) => n.page === page.key);
  const openRequests = pageNotes.filter((n) => n.kind === "publish" && !n.resolved);
  const canPublish = can(me, "content.publish");
  const myName = me?.display ?? "";
  const addNote = (text: string, section?: string) =>
    void notesApi.update((list) => [...list, { id: libraryId("note"), page: page.key, ...(section ? { section } : {}), kind: "comment", text, author: myName, at: new Date().toISOString() }]);
  const toggleNote = (id: string) => void notesApi.update((list) => list.map((n) => (n.id === id ? { ...n, resolved: !n.resolved } : n)));
  const removeNote = (id: string) => void notesApi.update((list) => list.filter((n) => n.id !== id));
  const openComments = (section?: string) => pageNotes.filter((n) => n.kind === "comment" && !n.resolved && (n.section ?? "") === (section ?? "")).length;
  const [others, setOthers] = useState<OtherPage[] | null>(null);
  useEffect(() => setOthers(null), [page]);
  const loadOthers = async () => {
    const list = await Promise.all(
      allPages.filter((p) => (p.layout || p.landing) && p.key !== page.key).map(async (p) => {
        const def = layoutDef(p)!;
        try {
          const r = await api<{ draft: { data: Record<string, unknown> } | null }>(`/v1/manage/entries/${encodeURIComponent(def.entry)}`);
          const list = (getAt(r.draft?.data ?? {}, def.path) as LayoutSection[] | undefined) ?? [];
          return { key: p.key, label: p.label, blocks: list.filter((s) => isBlockKind(s.type)) };
        } catch {
          return { key: p.key, label: p.label, blocks: [] };
        }
      }),
    );
    setOthers(list);
  };
  const saveSection = (s: LayoutSection) => {
    const name = (s.props?.title as Record<string, string> | undefined)?.fa || BLOCKS[s.type as BlockKind]?.label || s.type;
    void library.update((l) => ({ ...l, sections: [...l.sections, { id: libraryId("section"), name, section: { type: s.type as BlockKind, ...(s.props ? { props: structuredClone(s.props) } : {}), ...(s.look ? { look: structuredClone(s.look) } : {}) } }] }));
    toast(`«${name}» در کتابخانه ذخیره شد؛ در «افزودن بخش» هر صفحه در دسترس است.`, { tone: "ok" });
  };
  const [drag, setDrag] = useState<number | null>(null);
  const device: Device = width <= 390 ? "mobile" : width <= 768 ? "tablet" : "desktop";

  // Text styles: font, size, weight and colour of the text clicked on the page (global.site →
  // textStyles). The page shows a change at once (CSS sent to the frame); it is saved shortly after.
  const [textSel, setTextSel] = useState<TextFocus | null>(null);
  useEffect(() => setTextSel(null), [page]);
  const [tsPending, setTsPending] = useState<TextStyle[] | null>(null);
  const tsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const siteDoc = docs?.["global.site"];
  const siteFonts = siteDoc?.data.fonts as FontSettings | undefined;
  const textStyles = useMemo(() => tsPending ?? readTextStyles(siteDoc?.data.textStyles), [tsPending, siteDoc]);
  const textStyleCss = useMemo(() => {
    const q = (v: string) => v.replace(/["\\]/g, "\\$&");
    return textStyles
      .map((st) => {
        const sel = `[data-opex-owner="${q(st.entry)}"]:is([data-opex-path="${q(st.path)}"],[data-opex-path="${q(st.path)}@${locale}"])`;
        return textStyleRule(sel, st, locale, siteFonts);
      })
      .join("");
  }, [textStyles, locale, siteFonts]);
  useEffect(() => {
    send({ type: "text-styles", css: textStyleCss });
  }, [textStyleCss, send, nonce, url]);
  const setTextStyle = (st: TextStyle | undefined) => {
    if (!textSel || !siteDoc) return;
    const mine = (x: TextStyle) => x.entry === textSel.entry && x.path === textSel.path;
    const before = textStyles.find(mine);
    const next = [...textStyles.filter((x) => !mine(x)), ...(st ? [st] : [])];
    setTsPending(next);
    if (tsTimer.current) clearTimeout(tsTimer.current);
    // A part taken away can only leave the page on a reload (the saved rule still applies until then).
    const removed = !!before && (!st || Object.keys(before).some((k) => !(k in st)) || (["font", "size"] as const).some((k) => Object.keys(before[k] ?? {}).some((x) => !(x in (st[k] ?? {})))));
    tsTimer.current = setTimeout(() => {
      const d = docsRef.current?.["global.site"];
      if (d) change("global.site", { ...d.data, textStyles: next }, removed ? "whole" : "live");
      setTsPending(null);
    }, 500);
  };
  const [lookImage, setLookImage] = useState<string | null>(null);
  const setLook = (id: string, look: LayoutSection["look"]) => setSections(sections.map((x) => (x.id === id ? (look ? { ...x, look } : (Object.fromEntries(Object.entries(x).filter(([k]) => k !== "look")) as LayoutSection)) : x)));
  const toggleHidden = (i: number) => setSections(sections.map((x, j) => (j === i ? { ...x, enabled: !x.enabled } : x)));
  const duplicate = (i: number) => {
    const s = sections[i]!;
    let n = 1;
    while (sections.some((x) => x.id === `${s.type}-${n}`)) n++;
    setSections([...sections.slice(0, i + 1), { ...structuredClone(s), id: `${s.type}-${n}` }, ...sections.slice(i + 1)]);
  };
  /** Quick actions from the section frame on the page (phase 3). */
  const sectionAction = (id: string, action: string) => {
    const i = sections.findIndex((x) => x.id === id);
    if (i < 0 || !edit) return;
    const s = sections[i]!;
    const block = isBlockKind(s.type);
    if (action === "up") move(i, i - 1);
    else if (action === "down") move(i, i + 1);
    else if (action === "hide") {
      if (!block && sectionDef(s.type)?.fixed) return setNotice("این بخش اصلی صفحه است و پنهان نمی‌شود.");
      toggleHidden(i);
      toast("بخش پنهان شد؛ از فهرست بخش‌ها دوباره نمایش دهید.", { undo });
    } else if (action === "duplicate") {
      if (!block) return setNotice("بخش‌های ثابت صفحه یک‌بار می‌آیند؛ رونوشت فقط برای بلوک‌ها است.");
      duplicate(i);
    }
  };

  // Landing pages (phase 8): create from a template, page settings in the inspector, delete.
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState(false);
  const landing = page.landing && docs?.[LANDING_KEY] ? landingsOf(docs[LANDING_KEY].data).find((x) => x.id === page.landing!.id) ?? null : null;
  const landingAt = page.landing ? `/pages[id=${page.landing.id}]` : "";
  const otherSlugs = (id?: string) => landings.filter((x) => x.id !== id).map((x) => x.slug);
  const createLanding = async (n: NewLanding) => {
    await flush();
    try {
      const r = await api<{ draft: { id: string; data: Record<string, unknown> } | null }>(`/v1/manage/entries/${LANDING_KEY}`);
      const data = r.draft?.data ?? { pages: [] };
      const list = landingsOf(data);
      if (slugProblem(n.slug, list.map((x) => x.slug))) throw new Error("این نشانی همین حالا گرفته شد؛ نشانی دیگری بنویسید.");
      const fresh = { ...newLanding(n.template, libraryId("page"), n.slug, n.name), locales: n.locales };
      await api(`/v1/manage/entries/${LANDING_KEY}`, { method: "PUT", body: { data: { ...data, pages: [...((data.pages as unknown[]) ?? []), fresh] }, base_revision_id: r.draft?.id ?? null } });
      setCreating(false);
      await loadLandings();
      setPage(landingDef(fresh));
      toast(`صفحهٔ «${n.name}» ساخته شد؛ هنوز روی سایت نیست.`, { tone: "ok" });
    } catch (e) {
      toast(e instanceof Error ? e.message : "صفحه ساخته نشد.", { tone: "bad" });
    }
  };
  const openSettings = () =>
    landing && setSelected({ section: null, entry: LANDING_KEY, paths: LANDING_SETTINGS.map((k) => `${landingAt}/${k}`), title: "تنظیمات صفحه" });
  const setLandingField = (key: string, value: unknown) => docs?.[LANDING_KEY] && change(LANDING_KEY, setAt(docs[LANDING_KEY].data, `${landingAt}/${key}`, value), "whole");
  const removeLanding = () => {
    const d = docs?.[LANDING_KEY];
    if (!d || !page.landing) return;
    const id = page.landing.id;
    setRemoving(false);
    void saveWhole(LANDING_KEY, { ...d.data, pages: landingsOf(d.data).filter((x) => x.id !== id) }, false).then(async () => {
      await loadLandings();
      setPage(PAGES[0]!);
      toast("صفحه از پیش‌نویس حذف شد؛ با انتشار «صفحه‌های فرود» از سایت هم برداشته می‌شود. از «تاریخچه» برمی‌گردد.", { tone: "ok" });
    });
  };
  // A new address that is valid opens there (the preview link names the page).
  const slugNow = landing?.slug;
  useEffect(() => {
    if (!page.landing || !slugNow || slugNow === page.landing.slug || slugProblem(slugNow, otherSlugs(page.landing.id))) return;
    setLandings((list) => list.map((x) => (x.id === page.landing!.id ? { ...x, slug: slugNow } : x)));
    setPage({ ...page, landing: { ...page.landing, slug: slugNow } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugNow]);
  const slugIssue = landing ? slugProblem(landing.slug, otherSlugs(landing.id)) : "";

  const unpublished = docs ? Object.entries(docs).filter(([, d]) => d.draft && d.draft !== d.published).map(([k]) => k) : [];
  const pickImage = async (a: Asset) => {
    if (!picking || !docs) return;
    if (!a.mime.startsWith("image/")) return setNotice("فقط تصویر را می‌شود به‌جای تصویر گذاشت. مدل‌های سه‌بعدی (STEP یا GLB) در استودیوی سه‌بعدی و فهرست قطعات استفاده می‌شوند.");
    const d = docs[picking.entry]!;
    const p = picking.path || "/";
    const old = getAt(d.data, p);
    const value = typeof old === "string" ? assetUrl(a) : { ...(old as object), src: assetUrl(a), width: a.width ?? undefined, height: a.height ?? undefined };
    setPicking(null);
    change(picking.entry, setAt(d.data, p, value), "whole");
  };

  // Inspector: the selected built-in section's entry, or the selected block's own fields.
  const sel = selected?.section ? sections.findIndex((s) => s.id === selected.section) : -1;
  const selSection = sel >= 0 ? sections[sel] : null;
  const inspector = (() => {
    if (!docs || !selected) return null;
    if (selSection && isBlockKind(selSection.type)) {
      const kind = selSection.type;
      const schema: GroupField = { kind: "group", fields: Object.fromEntries(BLOCK_FIELDS[kind].map((k) => [k, BLOCK_PROPS.fields[k]!])) };
      const props = (selSection.props ?? {}) as Record<string, unknown>;
      return { title: BLOCKS[kind].label, schema, value: props, onChange: (v: Record<string, unknown>) => setSections(sections.map((s, i) => (i === sel ? { ...s, props: v } : s))) };
    }
    const def = selSection ? sectionDef(selSection.type) : undefined;
    const key = def ? def.entry : selected.entry;
    const d = key ? docs[key] : undefined;
    if (!d || !key) return null;
    // A section that names its paths shows only those parts of its entry (keys are the paths).
    const only = def?.paths ?? (selSection ? undefined : selected.paths);
    if (only?.length) {
      const paths = only.filter((p) => fieldAt(d.schema, p));
      const schema: GroupField = { kind: "group", fields: Object.fromEntries(paths.map((p) => [p, fieldAt(d.schema, p) as Field])) };
      const value = Object.fromEntries(paths.map((p) => [p, getAt(d.data, p)]));
      const onChange = (v: Record<string, unknown>) => {
        const changed = paths.filter((p) => !sameDoc(v[p], getAt(d.data, p)));
        const live = changed.length > 0 && changed.every((p) => LIVE_PATHS.includes(p));
        // The latest draft: the section's look may have changed the same entry since this edit began.
        const base = docsRef.current?.[key]?.data ?? d.data;
        change(key, paths.reduce<Record<string, unknown>>((acc, p) => (v[p] === undefined ? acc : setAt(acc, p, v[p])), base), live ? "live" : "whole");
      };
      return { title: def?.label ?? selected.title ?? "", schema, value, onChange };
    }
    return { title: def?.label ?? (key === "global.site" ? "سربرگ و پانویس" : "محتوای صفحه"), schema: d.schema, value: d.data, onChange: (v: Record<string, unknown>) => change(key, v, "whole") };
  })();
  // AI translation of what the inspector shows: a block is one item of the layout list; a built-in section is its whole entry.
  const translateTarget: TranslateTarget | null = (() => {
    if (!selected) return null;
    if (selSection && isBlockKind(selSection.type)) return L ? { kind: "entry", type: L.entry, scope: `${L.path}[id=${selSection.id}]` } : null;
    const def = selSection ? sectionDef(selSection.type) : undefined;
    const key = def ? def.entry : selected.entry;
    return key ? { kind: "entry", type: key } : null;
  })();
  // Inspector edits save after a pause (typing in a field is many changes).
  const [draftInspector, setDraftInspector] = useState<Record<string, unknown> | null>(null);
  // 3D stage sliders show on the page at once (E6): the scene takes the values while they move.
  const liveStage = draftInspector?.["/data/stage"];
  useEffect(() => {
    if (liveStage && typeof liveStage === "object") send({ type: "stage", stage: liveStage });
  }, [liveStage, send]);
  useEffect(() => setDraftInspector(null), [selected?.section, selected?.entry]);
  useEffect(() => {
    if (!draftInspector || !inspector) return;
    const t = setTimeout(() => {
      inspector.onChange(draftInspector);
      setDraftInspector(null);
    }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftInspector]);

  if (error && !docs) return <ErrorNote error={error} />;
  return (
    <div className="visual">
      <header className="vis-bar">
        <h1 className="row" style={{ gap: 8 }}>
          <PaintBrush size={20} aria-hidden /> ویرایشگر بصری
        </h1>
        <label className="sr-only" htmlFor="vis-page">
          صفحه
        </label>
        <select id="vis-page" value={page.key} onChange={(e) => setPage(allPages.find((p) => p.key === e.target.value)!)}>
          <optgroup label="صفحه‌های سایت">
            {PAGES.map((p) => (
              <option key={p.key} value={p.key}>
                {p.label}
              </option>
            ))}
          </optgroup>
          {landings.length > 0 && (
            <optgroup label="صفحه‌های فرود">
              {landings.map(landingDef).map((p) => (
                <option key={p.key} value={p.key}>
                  {p.label}
                </option>
              ))}
            </optgroup>
          )}
        </select>
        {edit && (
          <button type="button" className="btn ghost sm" onClick={() => setCreating(true)}>
            <FilePlus size={16} aria-hidden /> صفحهٔ تازه
          </button>
        )}
        <span className="loc-tabs" role="tablist" aria-label="زبان">
          {(["fa", "en", "tr"] as const).map((l) => (
            <button key={l} type="button" role="tab" aria-selected={locale === l} onClick={() => setLocale(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </span>
        <span className="seg" role="group" aria-label="اندازهٔ صفحه">
          {WIDTHS.map((x) => (
            <button key={x.w} type="button" aria-pressed={width === x.w} onClick={() => setWidth(x.w)} aria-label={x.label} title={x.label}>
              <x.icon size={18} aria-hidden />
            </button>
          ))}
        </span>
        <span className="seg" role="group" aria-label="واگرد">
          <button type="button" onClick={undo} disabled={!past.length} aria-label="واگرد (Ctrl+Z)" title="واگرد (Ctrl+Z)">
            <ArrowCounterClockwise size={18} aria-hidden />
          </button>
          <button type="button" onClick={redo} disabled={!future.length} aria-label="ازنو (Ctrl+Y)" title="ازنو (Ctrl+Y)">
            <ArrowClockwise size={18} aria-hidden />
          </button>
        </span>
        <button
          type="button"
          className="btn ghost sm"
          aria-pressed={selected?.paths?.[0] === "/buttons"}
          onClick={() => setSelected({ section: null, entry: "global.site", paths: ["/buttons"], title: "رنگ دکمه‌های سایت" })}
        >
          <PaintBrush size={16} aria-hidden /> رنگ دکمه‌ها
        </button>
        <span className="vis-status small" role="status" aria-live="polite">
          {status === "saving" ? "در حال ذخیره…" : status === "saved" ? "پیش‌نویس ذخیره شد" : status === "error" ? "ذخیره نشد" : ""}
        </span>
        <ShortcutHelp title="میان‌برهای ویرایشگر بصری" shortcuts={VISUAL_SHORTCUTS} />
        <button type="button" className="btn ghost sm" onClick={() => setHistory(true)} style={{ marginInlineStart: "auto" }}>
          <ClockCounterClockwise size={16} aria-hidden /> تاریخچه
        </button>
        {edit && (
          <button type="button" className="btn primary" disabled={!unpublished.length || status === "saving"} onClick={() => setReview(true)}>
            <UploadSimple size={16} aria-hidden /> {canPublish ? "انتشار" : "درخواست انتشار"}{unpublished.length ? ` (${num(unpublished.length)})` : ""}…
          </button>
        )}
      </header>
      {error && docs && (error.status === 409 ? (
        <p className="note warn" role="alert">
          این صفحه هم‌زمان جای دیگری ویرایش شده و آخرین تغییر شما ذخیره نشد.{" "}
          <button type="button" className="btn sm" onClick={() => void load()}>
            بارگذاری نسخهٔ تازه
          </button>
        </p>
      ) : (
        <ErrorNote error={error} />
      ))}
      {stale && (
        <p className="note warn" role="status">
          {stale} همین حالا پیش‌نویس این صفحه را تغییر داد. پیش از ادامه، نسخهٔ تازه را بار کنید تا کار هم را پاک نکنید.{" "}
          <button type="button" className="btn sm" onClick={() => void load()}>
            بارگذاری نسخهٔ تازه
          </button>
        </p>
      )}
      {canPublish && openRequests.length > 0 && (
        <div className="note requests" role="status">
          {openRequests.map((r) => (
            <span key={r.id}>
              <b>{r.author}</b> درخواست انتشار داده{r.text ? `: «${r.text}»` : ""} ({when(r.at)})
            </span>
          ))}
          <button type="button" className="btn sm primary" onClick={() => setReview(true)}>
            بررسی و انتشار
          </button>
          <button type="button" className="btn sm ghost" onClick={() => void notesApi.update((list) => list.map((n) => (openRequests.some((r) => r.id === n.id) ? { ...n, resolved: true } : n)))}>
            بستن درخواست
          </button>
        </div>
      )}
      {notice && (
        <p className="note" role="status">
          {notice}{" "}
          <button type="button" className="btn ghost sm" onClick={() => setNotice(null)}>
            بستن
          </button>
        </p>
      )}

      <div className="vis-body">
        <aside className="vis-panel" aria-label="بخش‌های صفحه">
          {landing && (
            <div className="landing-card">
              <span className="small">
                <code>/{locale}/{landing.slug}</code>
              </span>
              <span className={`badge ${landing.enabled ? "" : "warn"}`}>{landing.enabled ? "روی سایت (پس از انتشار)" : "منتشرنشده"}</span>
              {slugIssue && (
                <p className="small bad-text" role="alert">
                  {slugIssue}
                </p>
              )}
              <span className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="btn sm" onClick={openSettings} aria-pressed={selected?.title === "تنظیمات صفحه"}>
                  <GearSix size={15} aria-hidden /> تنظیمات صفحه
                </button>
                {edit && (
                  <button type="button" className="btn sm ghost" disabled={!!slugIssue} onClick={() => setLandingField("enabled", !landing.enabled)}>
                    {landing.enabled ? "خاموش کردن" : "روشن کردن"}
                  </button>
                )}
                {edit && (
                  <button type="button" className="btn sm ghost danger" onClick={() => setRemoving(true)}>
                    <Trash size={15} aria-hidden /> حذف صفحه
                  </button>
                )}
              </span>
            </div>
          )}
          {L ? (
            <>
              <h2 className="small muted">بخش‌ها</h2>
              <ol className="vis-sections">
                {sections.map((s, i) => {
                  const block = isBlockKind(s.type);
                  const Icon = block ? BLOCKS[s.type as BlockKind].icon : Rows;
                  return (
                    <li
                      key={s.id}
                      aria-current={selected?.section === s.id ? "true" : undefined}
                      data-off={!s.enabled}
                      draggable={edit}
                      onDragStart={() => setDrag(i)}
                      onDragOver={(e) => drag !== null && e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (drag !== null) move(drag, i);
                        setDrag(null);
                      }}
                    >
                      <span className="grip" aria-hidden>
                        <DotsSixVertical size={16} />
                      </span>
                      <button
                        type="button"
                        className="vs-main"
                        onClick={() => {
                          setSelected({ section: s.id, entry: block ? L.entry : (sectionDef(s.type)?.entry ?? L.entry) });
                          send({ type: "select", section: s.id });
                        }}
                      >
                        <Icon size={16} aria-hidden />
                        <span>{block ? (s.props?.title?.fa || BLOCKS[s.type as BlockKind].label) : (sectionDef(s.type)?.label ?? s.type)}</span>
                        {openComments(s.id) > 0 && (
                          <span className="vs-badge" title="یادداشت باز">
                            💬 {openComments(s.id).toLocaleString("fa")}
                          </span>
                        )}
                        {lookBadges(s.look).map((b) => (
                          <span key={b} className="vs-badge">
                            {b}
                          </span>
                        ))}
                      </button>
                      {edit && (
                        <span className="vs-tools">
                          <button type="button" className="btn ghost icon-btn sm" aria-label={s.enabled ? "پنهان کردن" : "نمایش"} disabled={!block && !!sectionDef(s.type)?.fixed} onClick={() => toggleHidden(i)}>
                            {s.enabled ? <Eye size={15} aria-hidden /> : <EyeSlash size={15} aria-hidden />}
                          </button>
                          <button type="button" className="btn ghost icon-btn sm" aria-label="بالا" disabled={i === 0} onClick={() => move(i, i - 1)}>
                            <ArrowUp size={15} aria-hidden />
                          </button>
                          <button type="button" className="btn ghost icon-btn sm" aria-label="پایین" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)}>
                            <ArrowDown size={15} aria-hidden />
                          </button>
                          {block && (
                            <>
                              <button
                                type="button"
                                className="btn ghost icon-btn sm"
                                aria-label="رونوشت"
                                onClick={() => duplicate(i)}
                              >
                                <Copy size={15} aria-hidden />
                              </button>
                              {library.lib && (
                                <button type="button" className="btn ghost icon-btn sm" aria-label="ذخیره در کتابخانه" title="ذخیره در کتابخانه" onClick={() => saveSection(s)}>
                                  <BookmarkSimple size={15} aria-hidden />
                                </button>
                              )}
                              <button type="button" className="btn ghost icon-btn sm danger" aria-label="حذف" onClick={() => (setSections(sections.filter((_, j) => j !== i)), toast("بخش حذف شد.", { undo }))}>
                                <Trash size={15} aria-hidden />
                              </button>
                            </>
                          )}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
              {edit && (
                <button type="button" className="btn" onClick={() => setAdding(sel >= 0 ? sel + 1 : sections.length)}>
                  <Plus size={16} aria-hidden /> افزودن بخش{sel >= 0 ? " بعد از انتخاب‌شده" : ""}
                </button>
              )}
            </>
          ) : (
            <p className="small muted">چیدمان این صفحه ثابت است؛ متن‌ها و تصویرها را روی خود صفحه ویرایش کنید.</p>
          )}
          <div className="vis-help small muted">
            <p>روی هر متن کلیک کنید و بنویسید؛ Enter یا کلیک بیرون، ذخیره می‌کند و Esc لغو.</p>
            <p>روی تصویر کلیک کنید تا جایگزین شود.</p>
            <p>پیوندها در این حالت باز نمی‌شوند (Ctrl + کلیک باز می‌کند).</p>
          </div>
        </aside>

        <div className="vis-stage" ref={box}>
          {!url || !docs ? (
            <Loading rows={8} />
          ) : (
            <div className="vis-device" style={{ inlineSize: width * scale, blockSize: `calc((100dvh - 120px))` }} dir="ltr">
              <iframe
                key={`${url}-${nonce}`}
                ref={frame}
                title="صفحهٔ در حال ویرایش"
                src={url}
                style={{ width, height: `calc((100dvh - 120px) / ${scale})`, transform: `scale(${scale})`, transformOrigin: "0 0" }}
                onLoad={() => setTimeout(sendContent, 300)}
              />
            </div>
          )}
        </div>

        <aside className="vis-inspector" aria-label="ویرایش بخش">
          {textSel && siteDoc && (
            <TextStyleEditor
              key={`${textSel.entry}${textSel.path}`}
              focus={textSel}
              style={textStyles.find((x) => x.entry === textSel.entry && x.path === textSel.path)}
              locale={locale}
              device={device}
              families={siteFonts?.families ?? []}
              canEdit={edit}
              onChange={setTextStyle}
              onClose={() => setTextSel(null)}
            />
          )}
          {!inspector ? (
            <>
              <div className="empty small">
                <p>یک بخش را روی صفحه یا در فهرست انتخاب کنید.</p>
                <p>برچسب آبی بالای هر بخش را بزنید تا فیلدهایش اینجا بیاید.</p>
              </div>
              {notesApi.notes && <SectionNotes title="یادداشت‌های این صفحه" notes={pageNotes.filter((n) => n.kind === "comment" && !n.section)} me={myName} canEdit={edit} onAdd={(text) => addNote(text)} onToggle={toggleNote} onRemove={removeNote} />}
            </>
          ) : (
            <>
              <div className="row" style={{ justifyContent: "space-between", marginBlockEnd: 8 }}>
                <h2 style={{ margin: 0 }}>{inspector.title}</h2>
                {edit && translateTarget && (
                  <AiTranslateButton
                    small
                    label="ترجمه"
                    title={`ترجمهٔ «${inspector.title}» با هوش مصنوعی`}
                    target={translateTarget}
                    beforeRun={flush}
                    onDone={(r) => {
                      if (!r.written) return;
                      void load();
                      reloadFrame();
                    }}
                  />
                )}
              </div>
              {selSection && (sectionDef(selSection.type)?.styles.length ?? 0) > 0 && (
                <label className="stack" style={{ gap: 4, marginBlockEnd: 12 }}>
                  <span className="small" style={{ fontWeight: 600 }}>
                    سبک نمایش این بخش
                  </span>
                  <select
                    value={selSection.style ?? sectionDef(selSection.type)!.styles[0]}
                    disabled={!edit}
                    onChange={(e) => setSections(sections.map((x) => (x.id === selSection.id ? { ...x, style: e.target.value } : x)))}
                  >
                    {sectionDef(selSection.type)!.styles.map((st) => (
                      <option key={st} value={st}>
                        {STYLE_LABEL[st] ?? st}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {selSection && L && (
                <SectionLookEditor
                  key={`${selSection.id}-${device}`}
                  look={selSection.look}
                  device={device}
                  canEdit={edit}
                  onChange={(look) => setLook(selSection.id, look)}
                  onPickImage={() => setLookImage(selSection.id)}
                  presets={
                    library.lib
                      ? {
                          saved: library.lib.styles,
                          save: (look) => {
                            const name = `سبک ${(library.lib!.styles.length + 1).toLocaleString("fa")}`;
                            void library.update((l) => ({ ...l, styles: [...l.styles, { id: libraryId("style"), name, look: structuredClone(look) }] }));
                            toast(`«${name}» ذخیره شد.`, { tone: "ok" });
                          },
                          remove: (id) => void library.update((l) => ({ ...l, styles: l.styles.filter((x) => x.id !== id) })),
                        }
                      : undefined
                  }
                />
              )}
              {Object.entries(inspector.schema.fields).map(([k, f]) => {
                const value = (draftInspector ?? inspector.value)[k];
                return (
                  <FieldEditor
                    key={k}
                    field={f}
                    name={k.split("/").pop() || k}
                    path={k.startsWith("/") ? k : `/${k}`}
                    value={value}
                    orig={inspector.value[k]}
                    onChange={(x) => setDraftInspector({ ...(draftInspector ?? inspector.value), [k]: x })}
                    ctx={{ canEdit: edit, superAdmin: me?.role === "super_admin" }}
                  />
                );
              })}
              {notesApi.notes && (
                <SectionNotes
                  title={selSection ? "یادداشت‌های این بخش" : "یادداشت‌ها"}
                  notes={pageNotes.filter((n) => n.kind === "comment" && (n.section ?? "") === (selSection?.id ?? ""))}
                  me={myName}
                  canEdit={edit}
                  onAdd={(text) => addNote(text, selSection?.id)}
                  onToggle={toggleNote}
                  onRemove={removeNote}
                />
              )}
            </>
          )}
        </aside>
      </div>

      <AddSection
        open={adding !== null}
        onClose={() => setAdding(null)}
        saved={library.lib?.sections ?? []}
        onAdd={(b) => adding !== null && insertBlock(b, adding)}
        onRemoveSaved={(id) => void library.update((l) => ({ ...l, sections: l.sections.filter((x) => x.id !== id) }))}
        others={others}
        onLoadOthers={() => void loadOthers()}
        labelOf={(t) => BLOCKS[t as BlockKind]?.label ?? t}
        canEdit={edit}
      >
        <div className="block-grid">
          {BLOCK_KINDS.map((k) => {
            const b = BLOCKS[k];
            return (
              <button key={k} type="button" className="block-tile" onClick={() => adding !== null && addBlock(k, adding)}>
                <b.icon size={28} aria-hidden />
                <b>{b.label}</b>
                <span className="small muted">{b.text}</span>
              </button>
            );
          })}
        </div>
      </AddSection>
      <PublishReview
        open={review}
        canPublish={canPublish}
        onRequest={async (keys, message) => {
          const ok = await notesApi.update((list) => [...list, { id: libraryId("req"), page: page.key, kind: "publish", text: message, author: myName, at: new Date().toISOString(), entries: keys }]);
          if (!ok) throw new Error("درخواست ذخیره نشد.");
          toast("درخواست انتشار فرستاده شد؛ منتشرکننده‌ها آن را بالای همین صفحه می‌بینند.", { tone: "ok" });
        }}
        onClose={() => setReview(false)}
        entries={page.entries.map((k) => ({ key: k, label: entryLabel(k, page) }))}
        beforeRun={flush}
        onDone={(keys) => {
          setDocs((s) => (s ? Object.fromEntries(Object.entries(s).map(([k, d]) => [k, keys.includes(k) ? { ...d, published: d.draft } : d])) : s));
          toast("انجام شد؛ سایت تا چند ثانیهٔ دیگر به‌روز می‌شود.", { tone: "ok" });
          if (openRequests.length) void notesApi.update((list) => list.map((n) => (n.kind === "publish" && n.page === page.key && !n.resolved ? { ...n, resolved: true } : n)));
          void load();
        }}
      />
      <HistoryPanel
        open={history}
        onClose={() => setHistory(false)}
        entries={page.entries.map((k) => ({ key: k, label: entryLabel(k, page) }))}
        canEdit={edit}
        onRestored={() => {
          void load();
          reloadFrame();
        }}
      />
      <Dialog open={!!lookImage} onClose={() => setLookImage(null)} title="تصویر پس‌زمینهٔ بخش" wide>
        <MediaLibrary
          accept="image/*"
          kinds={["image/"]}
          onPick={(a) => {
            const id = lookImage;
            setLookImage(null);
            const s = sections.find((x) => x.id === id);
            if (s && a.mime.startsWith("image/")) setLook(s.id, { ...s.look, backgroundImage: { src: assetUrl(a), width: a.width ?? undefined, height: a.height ?? undefined } });
          }}
        />
      </Dialog>
      <NewLandingPage open={creating} onClose={() => setCreating(false)} taken={landings.map((x) => x.slug)} onCreate={createLanding} />
      <Dialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="حذف صفحهٔ فرود"
        footer={
          <>
            <button type="button" className="btn ghost" onClick={() => setRemoving(false)}>
              انصراف
            </button>
            <button type="button" className="btn danger" onClick={removeLanding}>
              حذف صفحه
            </button>
          </>
        }
      >
        <p>«{page.label}» از پیش‌نویس حذف می‌شود. تا «صفحه‌های فرود» را منتشر نکنید روی سایت می‌ماند، و از «تاریخچه» هم برمی‌گردد.</p>
      </Dialog>
      <Dialog open={!!picking} onClose={() => setPicking(null)} title="جایگزینی تصویر" wide>
        <MediaLibrary onPick={pickImage} accept="image/*" kinds={["image/"]} />
      </Dialog>
    </div>
  );
}
