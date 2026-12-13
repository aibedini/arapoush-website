"use client";

import { useEffect } from "react";

/**
 * Visual editor bridge (P12). Loaded only in OPEX edit mode (draft mode + opex_edit cookie), inside
 * the console's frame; visitors never download it.
 *
 * The console sends the draft content of every entry on the page and, from each entry's schema, the
 * fields that are editable as text, number or image. Every element whose whole text equals one of
 * them, and every image whose source does, is marked editable: first against the entry of its
 * `[data-opex-entry]` scope, then the site entry (header and footer), then the page's other entries.
 * Text and numbers are edited in place (plain text only);
 * images and sections are picked here and edited in the console. Messages are origin-checked both
 * ways.
 *
 * Phase 5: sections are dragged by the frame's ⠿ handle; a blue line shows where they land.
 * Text styles: a text being edited is reported to the console with its look on the page (font,
 * size, weight, colour), and the console's style panel sends back CSS shown at once.
 * Phase 3: the section frame carries quick actions (move up or down, hide, duplicate) that the
 * console applies to the page layout, and text being edited gets a floating bar (done, cancel, and
 * its length).
 */
type Entries = Record<string, unknown>;
/** What the console says is editable in each entry (`editableLeaves` in @arapoush/schema). */
type Leaves = { texts: [string, string][]; numbers: [string, number][]; images: [string, string][] };
type Msg =
  | { source: "opex-console"; type: "content"; locale: string; entries: Entries; fields?: Record<string, Leaves> }
  | { source: "opex-console"; type: "select"; section: string | null }
  | { source: "opex-console"; type: "text"; entry: string; path: string; value: string }
  /** Live 3D stage values while a slider moves (E6); the page's 3D scene picks them up. */
  | { source: "opex-console"; type: "stage"; stage: Record<string, unknown> }
  /** Text styles being edited (font, size, weight, colour), as CSS shown on top of the saved ones. */
  | { source: "opex-console"; type: "text-styles"; css: string };

const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";
/** Persian and Arabic digits read as Latin ones, so "۲۷" on the page matches 27 in the content. */
const latin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => String(FA.includes(d) ? FA.indexOf(d) : AR.indexOf(d)));
const norm = (s: string) => latin(s.replace(/[‎‏]/g, "")).replace(/\s+/g, " ").trim();
const asNumber = (s: string) => {
  const t = norm(s).replace(/[,٬]/g, "");
  return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
const LOCS = ["fa", "en", "tr"];
const isLoc = (v: unknown): v is Record<string, string> => !!v && typeof v === "object" && !Array.isArray(v) && Object.keys(v).length > 0 && Object.keys(v).every((k) => LOCS.includes(k));

/** Older consoles send only the data: localized strings and images, found by shape. */
function legacyLeaves(data: unknown, locale: string): Leaves {
  const out: Leaves = { texts: [], numbers: [], images: [] };
  const walk = (v: unknown, p: string) => {
    if (isLoc(v)) {
      if (typeof v[locale] === "string") out.texts.push([`${p}@${locale}`, v[locale]!]);
      return;
    }
    if (typeof v === "string") {
      if (/^\/(images|media)\//.test(v)) out.images.push([p, v]);
      return;
    }
    if (Array.isArray(v)) return v.forEach((x, i) => walk(x, `${p}[${i}]`));
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (typeof o.src === "string" && /^\/(images|media)\//.test(o.src)) out.images.push([p, o.src]);
      for (const [k, x] of Object.entries(o)) if (k !== "src") walk(x, `${p}/${k}`);
    }
  };
  walk(data, "");
  return out;
}

/** Lookup tables of one entry: text and number to field paths, image source to field path. */
type Index = { texts: Map<string, string[]>; numbers: Map<number, string[]>; images: Map<string, string> };
function indexOf(l: Leaves): Index {
  const texts = new Map<string, string[]>();
  const numbers = new Map<number, string[]>();
  const images = new Map<string, string>();
  for (const [p, v] of l.texts) {
    const k = norm(v);
    if (k.length >= 2 || /\d/.test(k)) texts.set(k, [...(texts.get(k) ?? []), p]);
  }
  for (const [p, v] of l.numbers) numbers.set(v, [...(numbers.get(v) ?? []), p]);
  for (const [p, src] of l.images) if (!images.has(src)) images.set(src, p);
  return { texts, numbers, images };
}

/** The original path of an image, also through next/image (/_next/image?url=…). */
function imgSrc(img: HTMLImageElement) {
  const raw = img.getAttribute("src") ?? "";
  try {
    const u = new URL(raw, location.href);
    // Drafts sign unpublished media (`?pv=`); the console matches on the bare path.
    return u.pathname === "/_next/image" ? (u.searchParams.get("url") ?? "").split("?")[0]! : u.pathname;
  } catch {
    return raw;
  }
}

/** Non-empty text nodes inside an element (icons and other markup have none). */
const textNodes = (el: Element) => {
  const out: Text[] = [];
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.nodeValue?.trim()) out.push(n as Text);
  return out;
};
/**
 * The text an editable element shows its field in. A plain element is edited whole; when it also
 * holds markup (an icon, a hidden year, a line break), only its one text node is, so the markup stays.
 */
const target = (el: HTMLElement): Text | HTMLElement | null => {
  if (el.dataset.opexNode !== undefined) return (el.childNodes[Number(el.dataset.opexNode)] as Text | undefined) ?? null;
  if (!el.children.length) return el;
  const t = textNodes(el);
  return t.length === 1 ? t[0]! : null;
};
const getText = (el: HTMLElement) => {
  const t = target(el);
  return (t instanceof Text ? t.nodeValue : t?.textContent) ?? "";
};
const setText = (el: HTMLElement, v: string) => {
  const t = target(el);
  if (t instanceof Text) t.nodeValue = v;
  else if (t) t.textContent = v;
};

/** Elements that never show page text. */
const SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|PATH|IFRAME|CANVAS|VIDEO|AUDIO|SELECT|OPTION|TEXTAREA|INPUT|IMG|PICTURE|SOURCE|BR|HR)$/;
/** Elements that are text even when they hold inline markup (a link with an icon, a heading with a line break). */
const TEXT_TAGS = /^(H[1-6]|P|SPAN|LI|A|BUTTON|DT|DD|TD|TH|CAPTION|LEGEND|FIGCAPTION|SUMMARY|LABEL|SMALL|STRONG|EM|B|I|U|ADDRESS|BLOCKQUOTE|CITE|Q|TIME|MARK|ABBR)$/;

const STYLE = `
[data-opex-path]{cursor:text;transition:outline-color .15s}
[data-opex-path]:hover{outline:2px dashed #2f6fed;outline-offset:3px}
[data-opex-path][contenteditable]{outline:2px solid #2f6fed;outline-offset:3px;background:rgba(47,111,237,.06)}
img[data-opex-img]{cursor:pointer}
img[data-opex-img]:hover{outline:3px dashed #2f6fed;outline-offset:-3px}
#opex-frame{position:absolute;pointer-events:none;border:2px solid transparent;border-radius:4px;z-index:2147483646;transition:all .12s}
#opex-frame[data-on]{border-color:rgba(47,111,237,.55)}
#opex-frame[data-sel]{border-color:#2f6fed;box-shadow:0 0 0 4px rgba(47,111,237,.15)}
#opex-frame b{position:absolute;inset-block-start:-26px;inset-inline-start:-2px;pointer-events:auto;cursor:pointer;font:600 12px/1 system-ui,sans-serif;color:#fff;background:#2f6fed;padding:6px 8px;border-radius:4px 4px 0 0;white-space:nowrap}
#opex-frame .opex-acts{position:absolute;inset-block-start:-28px;inset-inline-end:-2px;display:none;gap:2px;pointer-events:auto}
#opex-frame[data-sec] .opex-acts{display:flex}
#opex-frame .opex-acts button,#opex-bar button{all:unset;box-sizing:border-box;min-width:26px;height:26px;padding:0 6px;display:inline-grid;place-items:center;cursor:pointer;font:600 12px/1 system-ui,sans-serif;color:#fff;background:#2f6fed;border-radius:4px}
#opex-frame .opex-acts button:hover,#opex-bar button:hover,#opex-frame .opex-acts button:focus-visible,#opex-bar button:focus-visible{background:#1d4fc4;outline:2px solid #fff;outline-offset:-4px}
#opex-frame [data-drag]{cursor:grab}
#opex-drop{position:absolute;z-index:2147483647;height:4px;background:#2f6fed;border-radius:2px;pointer-events:none;display:none;box-shadow:0 0 0 2px rgba(255,255,255,.8)}
#opex-drop[data-on]{display:block}
#opex-bar{position:absolute;z-index:2147483647;display:none;align-items:center;gap:4px;padding:4px;background:#0f1b33;color:#fff;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.25);font:500 12px/1 system-ui,sans-serif}
#opex-bar[data-on]{display:flex}
#opex-bar output{padding:0 6px;opacity:.8;font-variant-numeric:tabular-nums}
`;

export default function EditBridge({ consoleOrigin }: { consoleOrigin: string }) {
  useEffect(() => {
    // One bridge per page, even when React mounts effects twice (development).
    const w = window as Window & { __opexBridge?: boolean };
    if (window.parent === window || w.__opexBridge) return;
    w.__opexBridge = true;
    const post = (m: Record<string, unknown>) => window.parent.postMessage({ source: "opex-site", ...m }, consoleOrigin);
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);
    const frame = document.createElement("div");
    frame.id = "opex-frame";
    frame.innerHTML = '<b></b><span class="opex-acts"><button type="button" data-drag draggable="true" title="Drag to move" aria-label="Drag to move">⠿</button><button type="button" data-act="up" title="Move up" aria-label="Move up">↑</button><button type="button" data-act="down" title="Move down" aria-label="Move down">↓</button><button type="button" data-act="duplicate" title="Duplicate" aria-label="Duplicate">⧉</button><button type="button" data-act="hide" title="Hide" aria-label="Hide">⊘</button></span>';
    document.body.append(frame);
    // Floating bar over text being edited: done, cancel and its length.
    const bar = document.createElement("div");
    bar.id = "opex-bar";
    bar.innerHTML = '<button type="button" data-bar="done" title="Done (Enter)" aria-label="Done">✓</button><button type="button" data-bar="cancel" title="Cancel (Esc)" aria-label="Cancel">✕</button><output></output>';
    document.body.append(bar);
    let editing: { el: HTMLElement; cancel: () => void } | null = null;
    // Dragging a section by its frame handle onto another section (phase 5).
    const drop = document.createElement("div");
    drop.id = "opex-drop";
    document.body.append(drop);
    let dragging: string | null = null;
    let dropAt: { section: string; after: boolean } | null = null;
    const onDragStart = (e: DragEvent) => {
      if (!(e.target as HTMLElement).closest?.("#opex-frame [data-drag]") || !frame.dataset.section) return;
      dragging = frame.dataset.section;
      e.dataTransfer?.setData("text/plain", dragging);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
    const onDragOver = (e: DragEvent) => {
      if (!dragging) return;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const sec = el?.closest?.<HTMLElement>("[data-opex-section]");
      const r = sec && rectOf(sec);
      if (!sec || !r || sec.dataset.opexSection === dragging) {
        dropAt = null;
        return drop.removeAttribute("data-on");
      }
      e.preventDefault();
      const after = e.clientY + scrollY > r.top + r.height / 2;
      dropAt = { section: sec.dataset.opexSection!, after };
      Object.assign(drop.style, { top: `${(after ? r.top + r.height : r.top) - 2}px`, left: `${r.left}px`, width: `${r.width}px` });
      drop.setAttribute("data-on", "");
    };
    const onDrop = (e: DragEvent) => {
      if (!dragging) return;
      e.preventDefault();
      if (dropAt) post({ type: "section-move", section: dragging, target: dropAt.section, after: dropAt.after });
      onDragEnd();
    };
    const onDragEnd = () => {
      dragging = null;
      dropAt = null;
      drop.removeAttribute("data-on");
    };
    const placeBar = () => {
      if (!editing) return bar.removeAttribute("data-on");
      const r = editing.el.getBoundingClientRect();
      Object.assign(bar.style, { top: `${Math.max(0, r.top + scrollY - 40)}px`, left: `${Math.max(4, r.left + scrollX)}px` });
      bar.querySelector("output")!.textContent = String(getText(editing.el).length);
      bar.setAttribute("data-on", "");
    };
    let selected: string | null = null;
    let hovered: HTMLElement | null = null;
    let locale = document.documentElement.lang || "fa";

    const scopes = () => Array.from(document.querySelectorAll<HTMLElement>("[data-opex-entry]"));
    const rectOf = (el: HTMLElement) => {
      const kids = Array.from(el.children) as HTMLElement[];
      const rs = (getComputedStyle(el).display === "contents" ? kids : [el]).map((k) => k.getBoundingClientRect()).filter((r) => r.width || r.height);
      if (!rs.length) return null;
      const top = Math.min(...rs.map((r) => r.top));
      const left = Math.min(...rs.map((r) => r.left));
      return { top: top + scrollY, left: left + scrollX, width: Math.max(...rs.map((r) => r.right)) - left, height: Math.max(...rs.map((r) => r.bottom)) - top };
    };
    const place = (el: HTMLElement | null) => {
      const r = el && rectOf(el);
      if (!el || !r) return frame.removeAttribute("data-on");
      Object.assign(frame.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px`, height: `${r.height}px` });
      frame.setAttribute("data-on", "");
      frame.toggleAttribute("data-sel", el.dataset.opexSection === selected);
      frame.toggleAttribute("data-sec", !!el.dataset.opexSection);
      frame.dataset.section = el.dataset.opexSection ?? "";
      frame.querySelector("b")!.textContent = el.dataset.opexLabel ?? "";
    };
    const sectionOf = (n: Element | null) => n?.closest<HTMLElement>("[data-opex-section]") ?? null;

    /** Marks editable text, numbers and images on the whole page from the console's draft content. */
    const mark = (entries: Entries, fields?: Record<string, Leaves>) => {
      const all = fields ?? Object.fromEntries(Object.entries(entries).map(([k, d]) => [k, legacyLeaves(d, locale)]));
      const idx = new Map(Object.entries(all).map(([k, l]) => [k, indexOf(l)]));
      // The header and footer read the site entry on every page, even where the page did not mark them.
      if (idx.has("global.site"))
        for (const el of document.querySelectorAll<HTMLElement>("header, footer"))
          if (!el.closest("[data-opex-entry]")) {
            el.dataset.opexEntry = "global.site";
            el.dataset.opexLabel = el.tagName === "HEADER" ? "سربرگ" : "پانویس";
          }
      for (const el of document.querySelectorAll<HTMLElement>("[data-opex-path], [data-opex-img]"))
        if (!el.isContentEditable) {
          for (const a of ["opexPath", "opexImg", "opexOwner", "opexNode"]) delete el.dataset[a];
        }
      /** The entries to look in, nearest first: the element's scope, then the rest of the page's. */
      const order = (scope: HTMLElement | null) => {
        const own = scope?.dataset.opexEntry ?? "global.site";
        return [own, ...(own !== "global.site" ? ["global.site"] : []), ...Array.from(idx.keys()).filter((k) => k !== own && k !== "global.site")];
      };
      // A block scope (a page-builder section) only matches its own part of the entry.
      const within = (paths: string[] | undefined, base: string) => (base ? paths?.filter((p) => p.startsWith(base)) : paths);
      const find = (el: Element, scope: HTMLElement | null, pick: (i: Index, base: string) => string | undefined) => {
        for (const k of order(scope)) {
          const i = idx.get(k);
          const p = i && pick(i, k === scope?.dataset.opexEntry ? (scope.dataset.opexBase ?? "") : "");
          if (p !== undefined) return [k, p] as const;
        }
        return null;
      };

      // Innermost first, so a wrapper never takes the text of the element that shows it.
      const els = Array.from(document.body.querySelectorAll<HTMLElement>("*")).reverse();
      for (const el of els) {
        if (SKIP.test(el.tagName) || el.closest("form, #opex-frame, #opex-bar, [data-opex-skip]")) continue;
        if (el.isContentEditable || (!TEXT_TAGS.test(el.tagName) && el.children.length)) continue;
        // An element whose part is already marked (a stat's sub-line) can still show a line of its own.
        const whole = !el.querySelector("[data-opex-path]") && !!target(el);
        const text = el.textContent ?? "";
        if (!text.trim()) continue;
        const scope = el.closest<HTMLElement>("[data-opex-entry]");
        const byText = (t: string) => find(el, scope, (i, base) => within(i.texts.get(norm(t)), base)?.[0]);
        const num = asNumber(text);
        let hit =
          (whole ? byText(text) : null) ??
          // A number is only taken when one field of the entry holds it: never a guess between several.
          (num === null || !whole ? null : find(el, scope, (i, base) => { const ps = within(i.numbers.get(num), base); return ps?.length === 1 ? ps[0] : undefined; }));
        // Otherwise one line of it: a title beside a hidden year, the first line before a line break.
        if (!hit && el.children.length && TEXT_TAGS.test(el.tagName))
          for (const [n, node] of Array.from(el.childNodes).entries()) {
            if (node.nodeType !== Node.TEXT_NODE || norm(node.nodeValue ?? "").length < 2) continue;
            hit = byText(node.nodeValue ?? "");
            if (hit) {
              el.dataset.opexNode = String(n);
              break;
            }
          }
        if (!hit) continue;
        el.dataset.opexOwner = hit[0];
        el.dataset.opexPath = hit[1];
      }
      for (const img of document.querySelectorAll<HTMLImageElement>("img")) {
        if (img.closest("form, #opex-frame")) continue;
        const src = imgSrc(img);
        const hit = find(img, img.closest<HTMLElement>("[data-opex-entry]"), (i, base) => { const p = i.images.get(src); return p === undefined || (base && !p.startsWith(base)) ? undefined : p; });
        if (!hit) continue;
        img.dataset.opexImg = hit[1] || "/";
        img.dataset.opexOwner = hit[0];
      }
      post({ type: "marked", count: document.querySelectorAll("[data-opex-path]").length, images: document.querySelectorAll("img[data-opex-img]").length });
    };

    /** The page's own copy of an edited field, so marking again (after the page changes) still finds it. */
    const remember = (entry: string, path: string, value: string) => {
      const l = last?.fields?.[entry];
      if (!l) return;
      const n = asNumber(value);
      for (const t of l.texts) if (t[0] === path) t[1] = value;
      for (const t of l.numbers) if (t[0] === path && n !== null) t[1] = n;
    };
    const twins = (el: HTMLElement) => Array.from(document.querySelectorAll<HTMLElement>(`[data-opex-owner="${el.dataset.opexOwner}"][data-opex-path="${CSS.escape(el.dataset.opexPath!)}"]`));
    const startEdit = (el: HTMLElement) => {
      if (el.isContentEditable) return;
      el.contentEditable = "plaintext-only";
      el.focus();
      const before = getText(el);
      const send = () => {
        placeBar();
        const value = getText(el).trim();
        for (const t of twins(el)) if (t !== el) setText(t, value);
        remember(el.dataset.opexOwner!, el.dataset.opexPath!, value);
        post({ type: "edit", entry: el.dataset.opexOwner, path: el.dataset.opexPath, value });
      };
      const cancel = () => {
        setText(el, before);
        el.blur();
      };
      editing = { el, cancel };
      placeBar();
      // The style panel in the console: what the text looks like now, and how many other texts on
      // the page read the same words from another field (a style follows the field, not the spot).
      const cs = getComputedStyle(el);
      const same = norm(before);
      const others = Array.from(document.querySelectorAll<HTMLElement>("[data-opex-path]")).filter((x) => x !== el && norm(x.textContent ?? "") === same && (x.dataset.opexPath !== el.dataset.opexPath || x.dataset.opexOwner !== el.dataset.opexOwner)).length;
      post({ type: "text-focus", entry: el.dataset.opexOwner, path: el.dataset.opexPath, text: before.slice(0, 80), others, look: { fontSize: parseFloat(cs.fontSize) || null, fontWeight: Number(cs.fontWeight) || null, color: cs.color, fontFamily: cs.fontFamily } });
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          cancel();
        } else if (e.key === "Enter" && (el.dataset.opexNode !== undefined || !/^(P|DD|LI)$/.test(el.tagName))) {
          e.preventDefault();
          el.blur();
        }
      };
      const onBlur = () => {
        if (editing?.el === el) editing = null;
        placeBar();
        el.removeAttribute("contenteditable");
        el.removeEventListener("keydown", onKey);
        el.removeEventListener("input", send);
        if (getText(el) !== before) send();
      };
      el.addEventListener("keydown", onKey);
      el.addEventListener("input", send);
      el.addEventListener("blur", onBlur, { once: true });
    };

    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      const act = t.closest<HTMLElement>("#opex-frame [data-act]");
      if (act) {
        e.preventDefault();
        if (frame.dataset.section) post({ type: "section-action", section: frame.dataset.section, action: act.dataset.act });
        return;
      }
      if (t.closest("#opex-bar")) {
        e.preventDefault();
        return;
      }
      if (t.closest("#opex-frame b")) {
        e.preventDefault();
        if (hovered) post({ type: "select", section: hovered.dataset.opexSection ?? null, entry: hovered.dataset.opexEntry });
        return;
      }
      if (t.closest("form")) return; // forms stay usable
      const text = t.closest<HTMLElement>("[data-opex-path]");
      const img = t.closest<HTMLImageElement>("img[data-opex-img]");
      // Links and buttons never navigate while editing (Ctrl/Cmd-click still does).
      if (!e.ctrlKey && !e.metaKey && t.closest("a, button")) e.preventDefault();
      if (text) {
        e.preventDefault();
        startEdit(text);
      } else if (img) {
        e.preventDefault();
        post({ type: "pick-image", entry: img.dataset.opexOwner, path: img.dataset.opexImg });
      }
      const sec = sectionOf(t) ?? t.closest<HTMLElement>("[data-opex-entry]");
      if (sec) {
        selected = sec.dataset.opexSection ?? null;
        post({ type: "select", section: selected, entry: sec.dataset.opexEntry });
        place(sec);
      }
    };
    const onMove = (e: MouseEvent) => {
      // Over the frame's own label and actions the section stays as it is.
      if ((e.target as Element).closest?.("#opex-frame, #opex-bar")) return;
      const sec = sectionOf(e.target as Element) ?? (e.target as Element).closest<HTMLElement>("[data-opex-entry]");
      if (sec !== hovered) {
        hovered = sec;
        place(sec);
      }
    };
    const onMsg = (e: MessageEvent<Msg>) => {
      if (e.origin !== consoleOrigin || e.data?.source !== "opex-console") return;
      const m = e.data;
      if (m.type === "content") {
        locale = m.locale;
        last = m;
        mark(m.entries, m.fields);
      } else if (m.type === "select") {
        selected = m.section;
        const el = m.section ? document.querySelector<HTMLElement>(`[data-opex-section="${CSS.escape(m.section)}"]`) : null;
        if (el) {
          const r = rectOf(el);
          if (r) scrollTo({ top: Math.max(0, r.top - 80), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
          hovered = el;
          place(el);
        }
      } else if (m.type === "text-styles") {
        let live = document.getElementById("opex-ts-live");
        if (!live) {
          live = document.createElement("style");
          live.id = "opex-ts-live";
          document.body.append(live);
        }
        live.textContent = typeof m.css === "string" ? m.css : "";
        placeBar();
      } else if (m.type === "stage") {
        window.dispatchEvent(new CustomEvent("opex:stage", { detail: m.stage }));
      } else if (m.type === "text") {
        for (const el of document.querySelectorAll<HTMLElement>(`[data-opex-owner="${CSS.escape(m.entry)}"][data-opex-path="${CSS.escape(m.path)}"]`)) if (!el.isContentEditable) setText(el, m.value);
      }
    };
    const onScroll = () => {
      place(hovered);
      placeBar();
    };
    // Parts that appear later (the next hero slides, a configurator step, a carousel page) are marked
    // when they do.
    let last: Extract<Msg, { type: "content" }> | null = null;
    let again: ReturnType<typeof setTimeout> | undefined;
    const watch = new MutationObserver(() => {
      if (!last) return;
      clearTimeout(again);
      again = setTimeout(() => last && mark(last.entries, last.fields), 400);
    });
    watch.observe(document.body, { childList: true, subtree: true });

    const onBarDown = (e: MouseEvent) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-bar]");
      if (!b || !editing) return;
      e.preventDefault();
      if (b.dataset.bar === "cancel") editing.cancel();
      else editing.el.blur();
    };
    bar.addEventListener("mousedown", onBarDown);
    document.addEventListener("dragstart", onDragStart);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    document.addEventListener("dragend", onDragEnd);
    document.addEventListener("click", onClick, true);
    document.addEventListener("mousemove", onMove, { passive: true });
    window.addEventListener("message", onMsg);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    post({
      type: "ready",
      path: location.pathname,
      locale,
      scopes: scopes().map((s) => ({ entry: s.dataset.opexEntry, section: s.dataset.opexSection ?? null, label: s.dataset.opexLabel ?? null })),
    });
    return () => {
      watch.disconnect();
      clearTimeout(again);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("mousemove", onMove);
      window.removeEventListener("message", onMsg);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      style.remove();
      document.getElementById("opex-ts-live")?.remove();
      frame.remove();
      bar.removeEventListener("mousedown", onBarDown);
      bar.remove();
      document.removeEventListener("dragstart", onDragStart);
      document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDrop);
      document.removeEventListener("dragend", onDragEnd);
      drop.remove();
      w.__opexBridge = false;
    };
  }, [consoleOrigin]);
  return null;
}
