"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ANCHORS, BUILTIN_FONTS, LAYER_ANIMATIONS, LAYER_EASES, LAYER_LOOPS, newLayer, SLIDE_TRANSITIONS, SLIDER_DEFAULTS, sliderOf, type Device, type FontSettings, type Layer, type LayerKind, type Slide, type Slider } from "@arapoush/schema";
import {
  ArrowCounterClockwise,
  ArrowClockwise,
  ArrowDown,
  ArrowUp,
  Copy as CopyIcon,
  Desktop,
  DeviceMobile,
  DeviceTablet,
  Eye,
  EyeSlash,
  Image as ImageIcon,
  Play,
  Plus,
  Lock,
  LockOpen,
  MagnifyingGlassMinus,
  MagnifyingGlassPlus,
  GridFour,
  MonitorPlay,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  AlignTop,
  AlignCenterVertical,
  AlignBottom,
  ArrowsHorizontal,
  ArrowsVertical,
  Rectangle,
  Square,
  TextT,
  Trash,
  BookmarkSimple,
} from "@phosphor-icons/react";
import { previewSrc } from "@/lib/api";
import { Colour, MediaField, Num, Pick, Row, Seg, Texts, Toggle } from "./fields";
import { alignLayers, clone, DEVICE_LABEL, distributeLayers, L, overridden, read, reset, restackByOrder, uniqueKey, updateLayer, updateSlide, write, type AlignMode, type Target } from "./model";
import { LivePreview } from "./LivePreview";
import { LayerMenu, type MenuAction } from "./LayerMenu";
import { Stage } from "./Stage";
import { ButtonsPanel } from "./ButtonsPanel";
import { SlideLibrary, type SlideLibraryApi } from "./SlideLibrary";
import { SlideTimeline } from "./SlideTimeline";
import { useFeedback } from "@/components/ux/Feedback";
import { ShortcutHelp, type Shortcut } from "@/components/ux/ShortcutHelp";

const TRANSITION_LABEL: Record<string, string> = { inherit: "مثل تنظیمات اسلایدر", wipe: "پرده‌ای (طراحی فعلی)", fade: "محو شدن", slide: "کشویی", zoom: "زوم", circle: "دایره‌ای", curtain: "باز شدن از وسط", none: "بدون ترنزیشن" };
const EASE_LABEL: Record<string, string> = { smooth: "نرم (پیش‌فرض)", snappy: "سریع و قاطع", soft: "آرام", bounce: "کمی برگشت", elastic: "فنری", linear: "یکنواخت" };
const OUT_LABEL: Record<string, string> = { fade: "محو", up: "به پایین", down: "به بالا", start: "به سمت ابتدا", end: "به سمت انتها", zoom: "کوچک شدن", mask: "پنهان شدن از بالا" };
const LOOP_LABEL: Record<string, string> = { none: "بدون حرکت", float: "شناور (بالا و پایین)", pulse: "تپش (بزرگ و کوچک)", sway: "تاب خوردن", spin: "چرخش" };
/** ISO time ↔ the browser's datetime-local value (the operator's own clock). */
const toLocal = (iso?: string) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : undefined);
const ANIM_LABEL: Record<string, string> = { none: "بدون انیمیشن", fade: "محو", up: "از پایین", down: "از بالا", start: "از ابتدا (کنار متن)", end: "از انتها", zoom: "زوم", mask: "آشکار شدن" };
const KIND_LABEL: Record<LayerKind, string> = { text: "متن", image: "تصویر", button: "دکمه", shape: "شکل" };
const KIND_ICON: Record<LayerKind, React.ReactNode> = { text: <TextT size={16} />, image: <ImageIcon size={16} />, button: <Rectangle size={16} />, shape: <Square size={16} /> };
/** The builder's keyboard shortcuts (listed by «?»). */
export const SLIDER_SHORTCUTS: Shortcut[] = [
  { keys: ["Ctrl+Z"], label: "واگرد" },
  { keys: ["Ctrl+Shift+Z", "Ctrl+Y"], label: "انجام دوباره" },
  { keys: ["←", "→", "↑", "↓"], label: "جابه‌جایی لایهٔ انتخاب‌شده (نیم درصد)" },
  { keys: ["Shift+جهت"], label: "جابه‌جایی با گام بزرگ‌تر (۵ درصد)" },
  { keys: ["Delete", "Backspace"], label: "حذف لایهٔ انتخاب‌شده" },
  { keys: ["Ctrl+D"], label: "رونوشت لایه" },
  { keys: ["Shift+کلیک"], label: "افزودن لایه به انتخاب (چند لایه با هم)" },
  { keys: ["Ctrl+A"], label: "انتخاب همهٔ لایه‌های اسلاید" },
  { keys: ["Ctrl+C", "Ctrl+V"], label: "کپی و چسباندن لایه (در اسلاید دیگر هم)" },
  { keys: ["Alt+کشیدن"], label: "کشیدن بدون چسبیدن به خط‌های راهنما" },
  { keys: ["Esc"], label: "لغو انتخاب چندتایی" },
  { keys: ["?"], label: "همین فهرست" },
];
const ANCHOR_ARROW = ["↖", "↑", "↗", "←", "•", "→", "↙", "↓", "↘"];

type Props = {
  /** The whole `page.home.hero` entry data; the studio writes `slider` into it. */
  data: Record<string, unknown>;
  onChange: (d: Record<string, unknown>) => void;
  canEdit: boolean;
  fonts?: FontSettings;
  /** When the draft was last saved (the exact preview reloads then). */
  savedAt?: Date | null;
  /** The shared library (slide templates saved by the team). */
  library?: SlideLibraryApi;
};

/**
 * Slider builder: slides and layers on the start side, a live stage per device in the middle,
 * and the selected element's settings on the end side. Every value can differ per device
 * (desktop → tablet → mobile cascade); a dot marks what this device changes.
 */
export function SliderStudio({ data, onChange, canEdit, fonts, savedAt, library }: Props) {
  const stored = !!(data.slider as Slider | undefined)?.slides?.length;
  const slider = useMemo(() => sliderOf(data as Parameters<typeof sliderOf>[0]), [data]);
  const slides = useMemo(() => slider.slides ?? [], [slider]);
  const settings = { ...SLIDER_DEFAULTS, ...(slider.settings ?? {}) };
  const [slideKey, setSlideKey] = useState(slides[0]?.key ?? "");
  const [target, setTargetRaw] = useState<Target>({ kind: "copy" });
  /** Other layers selected with the target (Shift+click, Ctrl+A). */
  const [multi, setMulti] = useState<string[]>([]);
  const setTarget = (t: Target) => {
    setTargetRaw(t);
    setMulti([]);
  };
  const [zoom, setZoom] = useState(1);
  const [guides, setGuides] = useState(true);
  const [live, setLive] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number; key?: string } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [dragRow, setDragRow] = useState<string | null>(null);
  const [device, setDevice] = useState<Device>("desktop");
  const [locale, setLocale] = useState<"fa" | "en" | "tr">("fa");
  const [play, setPlay] = useState(0);
  const past = useRef<Slider[]>([]);
  const future = useRef<Slider[]>([]);
  const [, bump] = useState(0);
  const { toast } = useFeedback();

  const slide = slides.find((s) => s.key === slideKey) ?? slides[0];
  const slideIndex = slide ? slides.indexOf(slide) : -1;
  useEffect(() => {
    if (!slide && slides[0]) setSlideKey(slides[0].key);
  }, [slide, slides]);

  const fontMap = useMemo(() => {
    const m: Record<string, string> = { sans: "var(--font)", ui: "Inter, var(--font)", mark: "ui-monospace, monospace" };
    for (const f of fonts?.families ?? []) m[f.key] = `"opex-${f.key}", var(--font)`;
    return m;
  }, [fonts]);
  const fontOptions = useMemo(() => [...Object.entries(BUILTIN_FONTS), ...(fonts?.families ?? []).map((f) => [f.key, f.name] as const)] as [string, string][], [fonts]);
  useUploadedFonts(fonts);

  /** Every edit goes through here (one undo step, or merged into the current one while dragging). */
  const commit = useCallback(
    (next: Slider, merge = false) => {
      if (!merge) {
        past.current = [...past.current.slice(-80), slider];
        future.current = [];
      }
      onChange({ ...data, slider: next });
      bump((x) => x + 1);
    },
    [data, onChange, slider],
  );
  const startGesture = useCallback(() => {
    past.current = [...past.current.slice(-80), slider];
    future.current = [];
  }, [slider]);
  const undo = useCallback(() => {
    const p = past.current.pop();
    if (!p) return;
    future.current.push(slider);
    onChange({ ...data, slider: p });
    bump((x) => x + 1);
  }, [data, onChange, slider]);
  const redo = useCallback(() => {
    const f = future.current.pop();
    if (!f) return;
    past.current.push(slider);
    onChange({ ...data, slider: f });
    bump((x) => x + 1);
  }, [data, onChange, slider]);

  const setSlide = (s: Slide, merge = false) => commit(updateSlide(slider, s.key, () => s), merge);
  const setLayer = (key: string, fn: (l: Layer) => Layer | null) => slide && setSlide(updateLayer(slide, key, fn));
  const layer = target.kind === "layer" ? slide?.layers?.find((l) => l.key === target.key) : undefined;
  const selectedKeys = target.kind === "layer" ? [target.key, ...multi.filter((k) => k !== target.key)] : [];
  const toggleLayer = (key: string) => {
    if (target.kind !== "layer") return setTarget({ kind: "layer", key });
    if (key === target.key) {
      const [next, ...more] = multi;
      if (!next) return;
      setTargetRaw({ kind: "layer", key: next });
      return setMulti(more);
    }
    setMulti((m) => (m.includes(key) ? m.filter((k) => k !== key) : [...m, key]));
  };
  const CLIP = "opex:slider-clipboard";
  const copyLayers = (keys: string[]) => {
    const list = (slide?.layers ?? []).filter((l) => keys.includes(l.key));
    if (!list.length) return;
    try {
      localStorage.setItem(CLIP, JSON.stringify(list));
    } catch {}
    toast(list.length > 1 ? `${list.length} لایه کپی شد.` : "لایه کپی شد.");
  };
  const pasteLayers = () => {
    if (!slide) return;
    let list: Layer[] = [];
    try {
      list = JSON.parse(localStorage.getItem(CLIP) ?? "[]") as Layer[];
    } catch {}
    if (!list.length) return;
    const taken = (slide.layers ?? []).map((x) => x.key);
    const fresh = list.map((l) => {
      const key = uniqueKey(l.kind, taken);
      taken.push(key);
      const same = (slide.layers ?? []).some((x) => x.key === l.key);
      return { ...clone(l), key, ...(same ? { x: ((l.x as number) ?? 0) + 3, y: ((l.y as number) ?? 0) + 3 } : {}) } as Layer;
    });
    setSlide({ ...slide, layers: [...(slide.layers ?? []), ...fresh] });
    setTargetRaw({ kind: "layer", key: fresh[0]!.key });
    setMulti(fresh.slice(1).map((l) => l.key));
  };
  const removeLayers = (keys: string[]) => {
    if (!slide) return;
    setSlide({ ...slide, layers: (slide.layers ?? []).filter((l) => !keys.includes(l.key)) });
    setTarget({ kind: "slide" });
    toast(keys.length > 1 ? `${keys.length} لایه حذف شد.` : "لایه حذف شد.", { undo });
  };
  const setLocked = (keys: string[], locked: boolean) => slide && setSlide({ ...slide, layers: (slide.layers ?? []).map((l) => (keys.includes(l.key) ? { ...l, locked: locked || undefined } : l)) });
  const arrange = (mode: AlignMode | "distX" | "distY") => {
    if (!slide) return;
    setSlide(mode === "distX" ? distributeLayers(slide, selectedKeys, device, "x") : mode === "distY" ? distributeLayers(slide, selectedKeys, device, "y") : alignLayers(slide, selectedKeys, device, mode));
  };
  const runMenu = (a: MenuAction, key: string) => {
    const keys = selectedKeys.includes(key) ? selectedKeys : [key];
    const l = slide?.layers?.find((x) => x.key === key);
    if (!l) return;
    if (a === "copy") copyLayers(keys);
    else if (a === "paste") pasteLayers();
    else if (a === "duplicate") duplicateLayer(l);
    else if (a === "delete") removeLayers(keys);
    else if (a === "front") setLayer(key, (x) => write(x, device, { z: 100 }));
    else if (a === "back") setLayer(key, (x) => write(x, device, { z: 0 }));
    else if (a === "lock") setLocked(keys, !l.locked);
    else if (a === "hide") setLayer(key, (x) => write(x, device, { hidden: read(x, device, "hidden") ? undefined : true }));
  };

  // Keyboard: undo/redo, nudge, delete, duplicate.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el.closest("input, textarea, select, [contenteditable]")) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "z") return e.preventDefault(), e.shiftKey ? redo() : undo();
      if (mod && e.key.toLowerCase() === "y") return e.preventDefault(), redo();
      if (!canEdit || !slide) return;
      if (e.key === "Escape" && multi.length) return setMulti([]);
      if (mod && e.key.toLowerCase() === "a" && slide.layers?.length) {
        e.preventDefault();
        setTargetRaw({ kind: "layer", key: slide.layers[0]!.key });
        return setMulti(slide.layers.slice(1).map((l) => l.key));
      }
      if (mod && e.key.toLowerCase() === "c" && selectedKeys.length) return e.preventDefault(), copyLayers(selectedKeys);
      if (mod && e.key.toLowerCase() === "v") return e.preventDefault(), pasteLayers();
      if (selectedKeys.length > 1 && (e.key === "Delete" || e.key === "Backspace")) return e.preventDefault(), removeLayers(selectedKeys);
      if (layer && (e.key === "Delete" || e.key === "Backspace")) return e.preventDefault(), removeLayer(layer);
      if (layer && mod && e.key.toLowerCase() === "d") return e.preventDefault(), duplicateLayer(layer);
      const step = e.shiftKey ? 5 : 0.5;
      const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      const mv = arrows[e.key];
      if (!mv) return;
      const physical = locale === "fa" ? -mv[0] : mv[0];
      if (layer) {
        e.preventDefault();
        const keys = selectedKeys.filter((k) => !slide.layers?.find((x) => x.key === k)?.locked);
        setSlide({ ...slide, layers: (slide.layers ?? []).map((l) => (keys.includes(l.key) ? write(l, device, { x: Math.round(((read(l, device, "x") as number) ?? 0) * 10 + physical * 10) / 10, y: Math.round(((read(l, device, "y") as number) ?? 0) * 10 + mv[1] * 10) / 10 }) : l)) });
      } else if (target.kind === "copy" || target.kind === "product" || target.kind === "ctas") {
        e.preventDefault();
        const o = slide[target.kind];
        setSlide({ ...slide, [target.kind]: write(o, device, { dx: ((read(o, device, "dx") as number) ?? 0) + physical, dy: ((read(o, device, "dy") as number) ?? 0) + mv[1] }) });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const [picking, setPicking] = useState(false);
  /** «اسلاید تازه» opens the templates; the new slide goes after the current one. */
  const addSlide = () => setPicking(true);
  const addSlideFrom = (make: (key: string) => Slide) => {
    const s = make(uniqueKey("slide", slides.map((x) => x.key)));
    const list = [...slides];
    list.splice(slide ? slides.indexOf(slide) + 1 : list.length, 0, s);
    commit({ ...slider, slides: list });
    setSlideKey(s.key);
    setTarget({ kind: s.copy?.hidden ? "slide" : "copy" });
    setPicking(false);
  };
  const saveToLibrary = (s: Slide) => {
    if (!library) return;
    const name = s.name ?? (L(s.copy?.title, "fa").split("\n")[0] || s.key);
    library.save(clone(s), name);
    toast(`«${name}» در کتابخانه ذخیره شد؛ از «اسلاید تازه» در دسترس است.`, { tone: "ok" });
  };
  const duplicateSlide = (s: Slide) => {
    const c = { ...clone(s), key: uniqueKey(`${s.key}-copy`, slides.map((x) => x.key)), name: `${s.name ?? s.key} (کپی)` };
    const list = [...slides];
    list.splice(slides.indexOf(s) + 1, 0, c);
    commit({ ...slider, slides: list });
    setSlideKey(c.key);
  };
  const moveSlide = (s: Slide, by: number) => {
    const i = slides.indexOf(s);
    const j = i + by;
    if (j < 0 || j >= slides.length) return;
    const list = [...slides];
    [list[i], list[j]] = [list[j]!, list[i]!];
    commit({ ...slider, slides: list });
  };
  /** Deletes at once; the notice offers «برگردان» (one undo step), so nothing is asked first. */
  const removeSlide = (s: Slide) => {
    if (slides.length < 2) return;
    commit({ ...slider, slides: slides.filter((x) => x !== s) });
    toast(`اسلاید «${s.name ?? s.key}» حذف شد.`, { undo });
  };
  const addLayer = (kind: LayerKind) => {
    if (!slide) return;
    const l = newLayer(kind, uniqueKey(kind, (slide.layers ?? []).map((x) => x.key)));
    setSlide({ ...slide, layers: [...(slide.layers ?? []), l] });
    setTarget({ kind: "layer", key: l.key });
  };
  const removeLayer = (l: Layer) => {
    setLayer(l.key, () => null);
    setTarget({ kind: "slide" });
    toast(`لایهٔ «${l.name ?? KIND_LABEL[l.kind]}» حذف شد.`, { undo });
  };
  const duplicateLayer = (l: Layer) => {
    if (!slide) return;
    const c = { ...clone(l), key: uniqueKey(l.kind, (slide.layers ?? []).map((x) => x.key)), x: ((l.x as number) ?? 0) + 3, y: ((l.y as number) ?? 0) + 3 };
    setSlide({ ...slide, layers: [...(slide.layers ?? []), c] });
    setTarget({ kind: "layer", key: c.key });
  };
  /** Layer order = stacking order (z). Moving up the list brings it to the front. */
  const restack = (l: Layer, by: 1 | -1) => {
    if (!slide) return;
    const z = (read(l, device, "z") as number) ?? 50;
    setLayer(l.key, (x) => write(x, device, { z: Math.max(0, Math.min(100, z + by * 5)) }));
  };

  if (!slide) {
    return (
      <div className="card">
        <div className="card-body stack">
          <p>اسلایدی وجود ندارد.</p>
          {canEdit && (
            <button type="button" className="btn primary" onClick={addSlide}>
              <Plus size={16} aria-hidden /> اسلاید تازه
            </button>
          )}
        </div>
      <SlideLibrary open={picking} onClose={() => setPicking(false)} onPick={addSlideFrom} library={library} canEdit={canEdit} />
      </div>
    );
  }

  /** A responsive field of the selected object: reads/writes the current device. */
  const field = <T extends object>(obj: T | undefined, set: (o: T) => void) => ({
    v: (k: string) => read(obj, device, k),
    over: (k: string) => overridden(obj, device, k),
    set: (k: string, val: unknown) => set(write(obj, device, { [k]: val }) as T),
    reset: (k: string) => set(reset(obj, device, k) as T),
  });
  const R = (label: string, f: ReturnType<typeof field>, k: string, children: React.ReactNode, wide = false) => (
    <Row label={label} device={device} over={f.over(k)} onReset={() => f.reset(k)} wide={wide}>
      {children}
    </Row>
  );
  const dis = !canEdit;
  const fontPick = (f: ReturnType<typeof field>, k = "font") => <Pick value={f.v(k)} options={fontOptions} empty="فونت بخش (پیش‌فرض)" onChange={(x) => f.set(k, x)} disabled={dis} />;
  const slotCommon = (f: ReturnType<typeof field>) => (
    <>
      {R("پنهان در این دستگاه", f, "hidden", <Toggle label="پنهان" value={f.v("hidden")} onChange={(x) => f.set("hidden", x || undefined)} disabled={dis} />)}
      {R("جابه‌جایی افقی (٪ عرض)", f, "dx", <Num value={f.v("dx")} min={-100} max={100} step={0.5} onChange={(x) => f.set("dx", x)} disabled={dis} />)}
      {R("جابه‌جایی عمودی (٪ عرض)", f, "dy", <Num value={f.v("dy")} min={-100} max={100} step={0.5} onChange={(x) => f.set("dy", x)} disabled={dis} />)}
    </>
  );

  let inspector: React.ReactNode = null;
  let title = "";
  if (target.kind === "settings") {
    title = "تنظیمات کل اسلایدر";
    const s = settings;
    const set = (k: string, v: unknown) => commit({ ...slider, settings: { ...s, [k]: v } });
    inspector = (
      <>
        <Row label="ترنزیشن پیش‌فرض">
          <Pick value={s.transition} options={SLIDE_TRANSITIONS.map((t) => [t, TRANSITION_LABEL[t]!] as const)} onChange={(x) => set("transition", x ?? "wipe")} disabled={dis} />
        </Row>
        <Row label="مدت ترنزیشن (ثانیه)">
          <Num value={s.duration} min={0.2} max={4} step={0.05} onChange={(x) => set("duration", x ?? 1.25)} disabled={dis} />
        </Row>
        <Row label="پخش خودکار">
          <Toggle label="روشن" value={s.autoplay} onChange={(x) => set("autoplay", x)} disabled={dis} />
        </Row>
        <Row label="زمان هر اسلاید (ثانیه)">
          <Num value={s.interval} min={2} max={60} step={0.5} onChange={(x) => set("interval", x ?? 7)} disabled={dis} />
        </Row>
        <Row label="توقف با رفتن ماوس روی اسلایدر">
          <Toggle label="روشن" value={s.pauseOnHover} onChange={(x) => set("pauseOnHover", x)} disabled={dis} />
        </Row>
        <Row label="فلش‌های قبلی/بعدی">
          <Toggle label="نمایش" value={s.arrows} onChange={(x) => set("arrows", x)} disabled={dis} />
        </Row>
        <Row label="شمارهٔ اسلایدها و نوار پیشرفت">
          <Toggle label="نمایش" value={s.numbers} onChange={(x) => set("numbers", x)} disabled={dis} />
        </Row>
      </>
    );
  } else if (target.kind === "slide") {
    title = "اسلاید";
    const set = (k: string, v: unknown) => setSlide({ ...slide, [k]: v });
    inspector = (
      <>
        <Row label="نام (فقط در کنسول)">
          <input value={slide.name ?? ""} placeholder={slide.key} disabled={dis} onChange={(e) => set("name", e.target.value || undefined)} />
        </Row>
        <Row label="نمایش روی سایت">
          <Toggle label="نمایش داده شود" value={slide.enabled !== false} onChange={(x) => set("enabled", x)} disabled={dis} />
        </Row>
        <Row label="رنگ‌بندی پایه">
          <Seg value={slide.tone ?? "light"} options={[["light", "روشن"], ["dark", "تیره"]] as const} onChange={(x) => set("tone", x)} disabled={dis} />
        </Row>
        <Row label="ترنزیشن ورود به این اسلاید">
          <div className="row" style={{ flexWrap: "nowrap" }}>
            <Pick value={slide.transition ?? "inherit"} options={(["inherit", ...SLIDE_TRANSITIONS] as const).map((t) => [t, TRANSITION_LABEL[t]!] as const)} onChange={(x) => set("transition", x)} disabled={dis} />
            <button type="button" className="btn sm" onClick={() => setPlay((p) => p + 1)} title="پیش‌نمایش ترنزیشن">
              <Play size={14} aria-hidden /> پخش
            </button>
          </div>
        </Row>
        <Row label="زمان این اسلاید (ثانیه، ۰ = پیش‌فرض)">
          <Num value={slide.interval ?? 0} min={0} max={60} step={0.5} onChange={(x) => set("interval", x || undefined)} disabled={dis} />
        </Row>
        <h4 className="ss-h">زمان‌بندی و مخاطب</h4>
        <Row label="نمایش از">
          <input type="datetime-local" aria-label="نمایش از" value={toLocal(slide.from)} onChange={(e) => set("from", fromLocal(e.target.value))} disabled={dis} />
        </Row>
        <Row label="نمایش تا">
          <input type="datetime-local" aria-label="نمایش تا" value={toLocal(slide.until)} onChange={(e) => set("until", fromLocal(e.target.value))} disabled={dis} />
        </Row>
        <Row label="زبان‌ها (هیچ = همه)">
          <span className="row" style={{ gap: 10 }}>
            {(["fa", "en", "tr"] as const).map((l) => (
              <Toggle key={l} label={{ fa: "فارسی", en: "انگلیسی", tr: "ترکی" }[l]} value={!!slide.locales?.includes(l)} onChange={(x) => set("locales", toggleIn(slide.locales, l, x))} disabled={dis} />
            ))}
          </span>
        </Row>
        <Row label="رد شدن در">
          <span className="row" style={{ gap: 10 }}>
            <Toggle label="تبلت و موبایل" value={!!slide.hideOn?.includes("tablet")} onChange={(x) => set("hideOn", toggleIn(slide.hideOn, "tablet", x))} disabled={dis || slides.indexOf(slide) === 0} />
            <Toggle label="فقط موبایل" value={!!slide.hideOn?.includes("mobile")} onChange={(x) => set("hideOn", toggleIn(slide.hideOn, "mobile", x))} disabled={dis || slides.indexOf(slide) === 0} />
          </span>
        </Row>
        {slides.indexOf(slide) === 0 && <p className="small muted">اسلاید اول همراه صفحه بار می‌شود و در هیچ دستگاهی رد نمی‌شود.</p>}
        {(slide.from || slide.until) && <p className="small muted">سایت دست‌کم هر ساعت یک‌بار زمان‌بندی را بررسی می‌کند.</p>}
      </>
    );
  } else if (target.kind === "background") {
    title = "پس‌زمینه";
    const b = slide.background ?? {};
    const f = field(b, (o) => setSlide({ ...slide, background: o }));
    const setFixed = (k: string, v: unknown) => setSlide({ ...slide, background: { ...b, [k]: v } });
    inspector = (
      <>
        {R(device === "desktop" ? "تصویر" : `تصویر ${DEVICE_LABEL[device]}`, f, "image", <MediaField value={f.v("image")} onChange={(x) => f.set("image", x)} disabled={dis} />, true)}
        {device === "desktop" && (
          <Row label="تصویر نسخهٔ فارسی (راست‌به‌چپ)" wide>
            <MediaField value={b.imageRtl} onChange={(x) => setFixed("imageRtl", x)} disabled={dis} />
          </Row>
        )}
        {R("ویدیو (MP4/WebM)", f, "video", <MediaField kind="video" value={f.v("video")} onChange={(x) => f.set("video", x)} disabled={dis} />, true)}
        {R("ویدیو در این دستگاه", f, "noVideo", <Toggle label="خاموش (تصویر نشان داده شود)" value={f.v("noVideo")} onChange={(x) => f.set("noVideo", x || undefined)} disabled={dis} />)}
        {R("نقطهٔ کانونی افقی (٪)", f, "focusX", <Num value={f.v("focusX")} min={0} max={100} onChange={(x) => f.set("focusX", x)} disabled={dis} />)}
        {R("نقطهٔ کانونی عمودی (٪)", f, "focusY", <Num value={f.v("focusY")} min={0} max={100} onChange={(x) => f.set("focusY", x)} disabled={dis} />)}
        <p className="small muted">برای تعیین نقطهٔ کانونی روی پیش‌نمایش کلیک کنید؛ در برش‌های دیگر همان نقطه در کادر می‌ماند.</p>
        {R("رنگ روی تصویر", f, "overlay", <Colour value={f.v("overlay")} onChange={(x) => f.set("overlay", x)} disabled={dis} />)}
        {R("سایهٔ پشت متن (تبلت و موبایل)", f, "wash", <Pick value={f.v("wash") ?? "auto"} options={[["auto", "خودکار (طبق رنگ‌بندی)"], ["light", "روشن"], ["dark", "تیره"], ["none", "بدون سایه"]] as const} onChange={(x) => f.set("wash", x)} disabled={dis} />)}
        {device === "desktop" && (
          <>
            <Row label="رنگ پس‌زمینه">
              <Colour value={b.color} onChange={(x) => setFixed("color", x)} disabled={dis} />
            </Row>
            <Row label="قرینه در نسخهٔ فارسی">
              <Toggle label="تصویر در راست‌به‌چپ قرینه شود" value={b.mirrorRtl !== false} onChange={(x) => setFixed("mirrorRtl", x)} disabled={dis} />
            </Row>
            <Row label="زوم آرام (Ken Burns)">
              <Toggle label="روشن" value={b.kenBurns} onChange={(x) => setFixed("kenBurns", x || undefined)} disabled={dis} />
            </Row>
          </>
        )}
      </>
    );
  } else if (target.kind === "copy") {
    title = "متن اصلی اسلاید";
    const c = slide.copy ?? {};
    const f = field(c, (o) => setSlide({ ...slide, copy: o }));
    inspector = (
      <>
        <Row label="عنوان (خط دوم کم‌رنگ‌تر)" wide>
          <Texts multiline value={c.title} onChange={(x) => setSlide({ ...slide, copy: { ...c, title: x } })} disabled={dis} />
        </Row>
        <Row label="متن زیر عنوان" wide>
          <Texts multiline value={c.lead} onChange={(x) => setSlide({ ...slide, copy: { ...c, lead: x } })} disabled={dis} />
        </Row>
        {R("رنگ عنوان", f, "color", <Colour value={f.v("color")} onChange={(x) => f.set("color", x)} disabled={dis} />)}
        {R("رنگ خط دوم", f, "mutedColor", <Colour value={f.v("mutedColor")} onChange={(x) => f.set("mutedColor", x)} disabled={dis} />)}
        {R("رنگ متن زیر عنوان", f, "leadColor", <Colour value={f.v("leadColor")} onChange={(x) => f.set("leadColor", x)} disabled={dis} />)}
        {R("چینش", f, "align", <Seg value={f.v("align") ?? "start"} options={[["start", "ابتدا"], ["center", "وسط"], ["end", "انتها"]] as const} onChange={(x) => f.set("align", x === "start" ? undefined : x)} disabled={dis} />)}
        <h4 className="ss-h">اندازهٔ متن · {DEVICE_LABEL[device]}</h4>
        {R("اندازهٔ عنوان (px، خالی = طراحی سایت)", f, "titleSize", <Num value={f.v("titleSize")} min={10} max={200} onChange={(x) => f.set("titleSize", x)} disabled={dis} />)}
        {R("ضخامت عنوان", f, "titleWeight", <Pick value={f.v("titleWeight") ? String(f.v("titleWeight")) : ""} options={["300", "400", "500", "600", "700", "800", "900"].map((w) => [w, w] as const)} empty="پیش‌فرض" onChange={(x) => f.set("titleWeight", x ? Number(x) : undefined)} disabled={dis} />)}
        {R("فاصلهٔ خطوط عنوان", f, "titleLineHeight", <Num value={f.v("titleLineHeight")} min={0.6} max={3} step={0.05} onChange={(x) => f.set("titleLineHeight", x)} disabled={dis} />)}
        {R("اندازهٔ متن زیر عنوان (px)", f, "leadSize", <Num value={f.v("leadSize")} min={8} max={80} onChange={(x) => f.set("leadSize", x)} disabled={dis} />)}
        <p className="small muted">اندازه‌ها برای هر دستگاه جدا ذخیره می‌شوند؛ برای موبایل و تبلت، دستگاه را از بالا عوض کنید.</p>
        {R("عرض متن زیر عنوان (٪)", f, "leadWidth", <Num value={f.v("leadWidth")} min={10} max={100} onChange={(x) => f.set("leadWidth", x)} disabled={dis} />)}
        {R("فونت", f, "font", fontPick(f))}
        {slotCommon(f)}
        {R("ترتیب لایه (بالاتر = جلوتر، پیش‌فرض ۳۰)", f, "z", <Num value={f.v("z")} min={0} max={100} onChange={(x) => f.set("z", x)} disabled={dis} />)}
      </>
    );
  } else if (target.kind === "product") {
    title = "تصویر محصول";
    const p = slide.product ?? {};
    const f = field(p, (o) => setSlide({ ...slide, product: o }));
    inspector = (
      <>
        {R(device === "desktop" ? "تصویر (PNG شفاف یا WebP)" : `تصویر ${DEVICE_LABEL[device]}`, f, "image", <MediaField value={f.v("image")} onChange={(x) => f.set("image", x)} disabled={dis} />, true)}
        <Row label="توضیح تصویر (alt)" wide>
          <Texts value={p.alt} onChange={(x) => setSlide({ ...slide, product: { ...p, alt: x } })} disabled={dis} />
        </Row>
        {R("اندازه (×)", f, "scale", <Num value={f.v("scale")} min={0.2} max={3} step={0.05} onChange={(x) => f.set("scale", x)} disabled={dis} />)}
        {slotCommon(f)}
        {R("ترتیب لایه (پیش‌فرض ۲۰؛ بالاتر از ۳۰ = روی متن)", f, "z", <Num value={f.v("z")} min={0} max={100} onChange={(x) => f.set("z", x)} disabled={dis} />)}
      </>
    );
  } else if (target.kind === "ctas") {
    title = "دکمه‌ها";
    const f = field(slide.ctas ?? {}, (o) => setSlide({ ...slide, ctas: o }));
    inspector = <ButtonsPanel ctas={slide.ctas} onChange={(o) => setSlide({ ...slide, ctas: o })} device={device} disabled={dis} locale={locale} slot={slotCommon(f)} />;
  } else if (target.kind === "mark") {
    title = "نشان ARAPOUSH";
    const f = field(slide.mark ?? {}, (o) => setSlide({ ...slide, mark: o }));
    inspector = R("پنهان در این اسلاید", f, "hidden", <Toggle label="پنهان" value={f.v("hidden")} onChange={(x) => f.set("hidden", x || undefined)} disabled={dis} />);
  } else if (layer) {
    title = `لایهٔ ${KIND_LABEL[layer.kind]}`;
    const f = field(layer, (o) => setLayer(layer.key, () => o as Layer));
    const setFixed = (k: string, v: unknown) => setLayer(layer.key, (l) => ({ ...l, [k]: v }));
    const anim = layer.animation ?? {};
    const anchor = (f.v("anchor") as string) ?? "top-start";
    inspector = (
      <>
        <Row label="نام لایه">
          <input value={layer.name ?? ""} placeholder={layer.key} disabled={dis} onChange={(e) => setFixed("name", e.target.value || undefined)} />
        </Row>
        {(layer.kind === "text" || layer.kind === "button") && (
          <Row label={layer.kind === "button" ? "متن دکمه" : "متن"} wide>
            <Texts multiline={layer.kind === "text"} value={layer.text} onChange={(x) => setFixed("text", x)} disabled={dis} />
          </Row>
        )}
        {layer.kind === "text" && (
          <Row label="نوع متن (برای سئو)">
            <Pick value={layer.tag ?? "p"} options={[["p", "پاراگراف"], ["h2", "عنوان H2"], ["h3", "عنوان H3"], ["span", "متن ساده"]] as const} onChange={(x) => setFixed("tag", x)} disabled={dis} />
          </Row>
        )}
        {layer.kind === "image" && R(device === "desktop" ? "تصویر (هر فرمتی، PNG شفاف هم)" : `تصویر ${DEVICE_LABEL[device]}`, f, "image", <MediaField value={f.v("image")} onChange={(x) => f.set("image", x)} disabled={dis} />, true)}
        {layer.kind === "image" && (
          <Row label="توضیح تصویر (alt)" wide>
            <Texts value={layer.alt} onChange={(x) => setFixed("alt", x)} disabled={dis} />
          </Row>
        )}
        {layer.kind !== "shape" && (
          <Row label="لینک (اختیاری)">
            <input dir="ltr" value={layer.href ?? ""} placeholder="/fa/products یا #contact" disabled={dis} onChange={(e) => setFixed("href", e.target.value || undefined)} />
          </Row>
        )}
        <h4 className="ss-h">جایگاه و اندازه · {DEVICE_LABEL[device]}</h4>
        {R("نقطهٔ اتصال", f, "anchor", (
          <div className="ss-anchor" role="group" aria-label="نقطهٔ اتصال">
            {ANCHORS.map((a, i) => (
              <button key={a} type="button" aria-pressed={anchor === a} disabled={dis} onClick={() => f.set("anchor", a)} title={a}>
                {ANCHOR_ARROW[i]}
              </button>
            ))}
          </div>
        ))}
        {R("افقی (٪ از ابتدا)", f, "x", <Num value={f.v("x")} min={-50} max={150} step={0.5} onChange={(x) => f.set("x", x)} disabled={dis} />)}
        {R("عمودی (٪ از بالا)", f, "y", <Num value={f.v("y")} min={-50} max={150} step={0.5} onChange={(x) => f.set("y", x)} disabled={dis} />)}
        {R("عرض (٪ اسلاید، ۰ = خودکار)", f, "width", <Num value={f.v("width")} min={0} max={200} step={0.5} onChange={(x) => f.set("width", x)} disabled={dis} />)}
        {R("ترتیب لایه (z؛ متن اصلی ۳۰، محصول ۲۰)", f, "z", <Num value={f.v("z")} min={0} max={100} onChange={(x) => f.set("z", x)} disabled={dis} />)}
        {R("چرخش (درجه)", f, "rotate", <Num value={f.v("rotate")} min={-180} max={180} onChange={(x) => f.set("rotate", x)} disabled={dis} />)}
        {R("شفافیت", f, "opacity", <Num value={f.v("opacity")} min={0} max={1} step={0.05} onChange={(x) => f.set("opacity", x)} disabled={dis} />)}
        {R("پنهان در این دستگاه", f, "hidden", <Toggle label="پنهان" value={f.v("hidden")} onChange={(x) => f.set("hidden", x || undefined)} disabled={dis} />)}
        <h4 className="ss-h">ظاهر · {DEVICE_LABEL[device]}</h4>
        {layer.kind !== "image" && layer.kind !== "shape" && (
          <>
            {R("رنگ متن", f, "color", <Colour value={f.v("color")} onChange={(x) => f.set("color", x)} disabled={dis} />)}
            {R("اندازهٔ متن (px)", f, "fontSize", <Num value={f.v("fontSize")} min={6} max={400} onChange={(x) => f.set("fontSize", x)} disabled={dis} />)}
            {R("ضخامت", f, "fontWeight", <Pick value={f.v("fontWeight") ? String(f.v("fontWeight")) : ""} options={["300", "400", "500", "600", "700", "800", "900"].map((w) => [w, w] as const)} empty="پیش‌فرض" onChange={(x) => f.set("fontWeight", x ? Number(x) : undefined)} disabled={dis} />)}
            {R("فاصلهٔ خطوط", f, "lineHeight", <Num value={f.v("lineHeight")} min={0.6} max={3} step={0.05} onChange={(x) => f.set("lineHeight", x)} disabled={dis} />)}
            {R("چینش متن", f, "align", <Seg value={f.v("align") ?? "start"} options={[["start", "ابتدا"], ["center", "وسط"], ["end", "انتها"]] as const} onChange={(x) => f.set("align", x)} disabled={dis} />)}
            {R("فونت", f, "font", fontPick(f))}
          </>
        )}
        {layer.kind !== "image" && R(layer.kind === "text" ? "رنگ زمینه (اختیاری)" : "رنگ", f, "background", <Colour value={f.v("background")} onChange={(x) => f.set("background", x)} disabled={dis} />)}
        {R("گردی گوشه‌ها (px)", f, "radius", <Num value={f.v("radius")} min={0} max={999} onChange={(x) => f.set("radius", x)} disabled={dis} />)}
        {layer.kind !== "shape" && R("فاصلهٔ داخلی (px)", f, "padding", <Num value={f.v("padding")} min={0} max={200} onChange={(x) => f.set("padding", x)} disabled={dis} />)}
        <h4 className="ss-h">انیمیشن ورود (همهٔ دستگاه‌ها)</h4>
        <Row label="نوع">
          <Pick value={anim.type ?? "fade"} options={LAYER_ANIMATIONS.map((a) => [a, ANIM_LABEL[a]!] as const)} onChange={(x) => setFixed("animation", { ...anim, type: x })} disabled={dis} />
        </Row>
        <Row label="تأخیر (ثانیه)">
          <Num value={anim.delay ?? 0} min={0} max={10} step={0.05} onChange={(x) => setFixed("animation", { ...anim, delay: x })} disabled={dis} />
        </Row>
        <Row label="مدت (ثانیه)">
          <Num value={anim.duration ?? 0.8} min={0.1} max={5} step={0.05} onChange={(x) => setFixed("animation", { ...anim, duration: x })} disabled={dis} />
        </Row>
        <Row label="حرکت">
          <Pick value={anim.ease ?? "smooth"} options={LAYER_EASES.map((a) => [a, EASE_LABEL[a]!] as const)} onChange={(x) => setFixed("animation", { ...anim, ease: x })} disabled={dis} />
        </Row>
        <h4 className="ss-h">در طول نمایش و خروج</h4>
        <Row label="حرکت مداوم">
          <Pick value={anim.loop ?? "none"} options={LAYER_LOOPS.map((a) => [a, LOOP_LABEL[a]!] as const)} onChange={(x) => setFixed("animation", { ...anim, loop: x === "none" ? undefined : x })} disabled={dis} />
        </Row>
        {anim.loop && anim.loop !== "none" && (
          <Row label="هر دور (ثانیه)">
            <Num value={anim.loopSeconds ?? 4} min={1} max={30} step={0.5} onChange={(x) => setFixed("animation", { ...anim, loopSeconds: x })} disabled={dis} />
          </Row>
        )}
        <Row label="خروج">
          <Pick value={anim.out ?? ""} empty="محو (پیش‌فرض)" options={LAYER_ANIMATIONS.filter((a) => a !== "none").map((a) => [a, OUT_LABEL[a]!] as const)} onChange={(x) => setFixed("animation", { ...anim, out: x })} disabled={dis} />
        </Row>
        {anim.out && (
          <Row label="مدت خروج (ثانیه)">
            <Num value={anim.outDuration ?? 0.45} min={0.1} max={3} step={0.05} onChange={(x) => setFixed("animation", { ...anim, outDuration: x })} disabled={dis} />
          </Row>
        )}
      </>
    );
  }

  if (selectedKeys.length > 1) {
    title = `${selectedKeys.length} لایهٔ انتخاب‌شده`;
    const allLocked = selectedKeys.every((k) => slide.layers?.find((l) => l.key === k)?.locked);
    const tool = (mode: AlignMode | "distX" | "distY", label: string, icon: React.ReactNode, off = false) => (
      <button type="button" className="btn sm" onClick={() => arrange(mode)} disabled={dis || off} aria-label={label} title={label}>
        {icon}
      </button>
    );
    inspector = (
      <>
        <p className="small muted">با کشیدن یکی، همه با هم جابه‌جا می‌شوند. Esc انتخاب را لغو می‌کند.</p>
        <h4 className="ss-h">تراز کردن · {DEVICE_LABEL[device]}</h4>
        <div className="row" role="group" aria-label="تراز افقی" style={{ gap: 4 }}>
          {tool("start", "تراز ابتدا", locale === "fa" ? <AlignRight size={16} /> : <AlignLeft size={16} />)}
          {tool("centerX", "تراز وسط افقی", <AlignCenterHorizontal size={16} />)}
          {tool("end", "تراز انتها", locale === "fa" ? <AlignLeft size={16} /> : <AlignRight size={16} />)}
          {tool("distX", "فاصلهٔ یکسان افقی", <ArrowsHorizontal size={16} />, selectedKeys.length < 3)}
        </div>
        <div className="row" role="group" aria-label="تراز عمودی" style={{ gap: 4 }}>
          {tool("top", "تراز بالا", <AlignTop size={16} />)}
          {tool("middle", "تراز وسط عمودی", <AlignCenterVertical size={16} />)}
          {tool("bottom", "تراز پایین", <AlignBottom size={16} />)}
          {tool("distY", "فاصلهٔ یکسان عمودی", <ArrowsVertical size={16} />, selectedKeys.length < 3)}
        </div>
        <p className="small muted">تراز بر اساس نقطهٔ اتصال هر لایه است؛ لایه‌های قفل‌شده جابه‌جا نمی‌شوند.</p>
        <h4 className="ss-h">همه با هم</h4>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className="btn sm" disabled={dis} onClick={() => setLocked(selectedKeys, !allLocked)}>
            {allLocked ? <LockOpen size={14} aria-hidden /> : <Lock size={14} aria-hidden />} {allLocked ? "باز کردن قفل" : "قفل کردن"}
          </button>
          <button type="button" className="btn sm" onClick={() => copyLayers(selectedKeys)}>
            <CopyIcon size={14} aria-hidden /> کپی
          </button>
          <button type="button" className="btn sm danger" disabled={dis} onClick={() => removeLayers(selectedKeys)}>
            <Trash size={14} aria-hidden /> حذف
          </button>
        </div>
      </>
    );
  } else if (layer) {
    inspector = (
      <>
        <Row label="قفل در اسلایدساز">
          <Toggle label="قفل (روی بوم کشیده نمی‌شود)" value={layer.locked} onChange={(x) => setLocked([layer.key], !!x)} disabled={dis} />
        </Row>
        {inspector}
      </>
    );
  }

  const prevSlide = slides[(slideIndex - 1 + slides.length) % slides.length];
  const transition = slide.transition && slide.transition !== "inherit" ? slide.transition : settings.transition;
  const builtin: [Target, string, boolean][] = [
    [{ kind: "copy" }, "متن اصلی", !!read(slide.copy, device, "hidden")],
    [{ kind: "product" }, "تصویر محصول", !!read(slide.product, device, "hidden") || !read(slide.product, device, "image")],
    [{ kind: "ctas" }, "دکمه‌ها", !!read(slide.ctas, device, "hidden")],
    [{ kind: "mark" }, "نشان ARAPOUSH", !!read(slide.mark, device, "hidden")],
    [{ kind: "background" }, "پس‌زمینه", false],
  ];
  const isSel = (t: Target) => JSON.stringify(t) === JSON.stringify(target);
  const layersByZ = [...(slide.layers ?? [])].sort((a, b) => ((read(b, device, "z") as number) ?? 50) - ((read(a, device, "z") as number) ?? 50));

  return (
    <div className="ss">
      {!stored && (
        <div className="note" role="status">
          این اسلایدها از طراحی فعلی سایت خوانده شده‌اند. با اولین تغییر، در ساختار تازهٔ اسلایدساز ذخیره می‌شوند و سایت تا وقتی منتشر نکنید همان‌طور می‌ماند.
        </div>
      )}
      <div className="ss-top">
        <span className="seg" role="group" aria-label="دستگاه">
          {(
            [
              ["desktop", <Desktop key="d" size={18} />],
              ["tablet", <DeviceTablet key="t" size={18} />],
              ["mobile", <DeviceMobile key="m" size={18} />],
            ] as const
          ).map(([d, icon]) => (
            <button key={d} type="button" aria-pressed={device === d} onClick={() => setDevice(d)} style={{ paddingInline: 12, gap: 6, display: "inline-flex", alignItems: "center" }}>
              {icon} {DEVICE_LABEL[d]}
            </button>
          ))}
        </span>
        <span className="seg" role="group" aria-label="زبان پیش‌نمایش">
          {(["fa", "en", "tr"] as const).map((l) => (
            <button key={l} type="button" aria-pressed={locale === l} onClick={() => setLocale(l)} style={{ paddingInline: 10 }}>
              {l.toUpperCase()}
            </button>
          ))}
        </span>
        <span className="row" style={{ marginInlineStart: "auto" }}>
          <button type="button" className="btn sm" onClick={() => setPlay((p) => p + 1)}>
            <Play size={14} aria-hidden /> پخش ترنزیشن
          </button>
          <button type="button" className="btn sm ghost" onClick={undo} disabled={!past.current.length} title="واگرد (Ctrl+Z)">
            <ArrowCounterClockwise size={16} aria-hidden /> <span className="sr-only">واگرد</span>
          </button>
          <button type="button" className="btn sm ghost" onClick={redo} disabled={!future.current.length} title="انجام دوباره (Ctrl+Shift+Z)">
            <ArrowClockwise size={16} aria-hidden /> <span className="sr-only">انجام دوباره</span>
          </button>
          <span className="seg" role="group" aria-label="بزرگ‌نمایی">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))} disabled={zoom <= 0.5} aria-label="کوچک‌نمایی" title="کوچک‌نمایی">
              <MagnifyingGlassMinus size={16} aria-hidden />
            </button>
            <button type="button" onClick={() => setZoom(1)} aria-label={`${Math.round(zoom * 100)}٪ (اندازهٔ کادر)`} title="برگشت به اندازهٔ کادر" style={{ minInlineSize: 52 }}>
              {Math.round(zoom * 100)}٪
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.25) * 100) / 100))} disabled={zoom >= 2} aria-label="بزرگ‌نمایی" title="بزرگ‌نمایی">
              <MagnifyingGlassPlus size={16} aria-hidden />
            </button>
          </span>
          <button type="button" className="btn sm ghost" aria-pressed={guides} onClick={() => setGuides((g) => !g)} title="حاشیهٔ امن و خط‌های وسط">
            <GridFour size={16} aria-hidden /> راهنما
          </button>
          <button type="button" className="btn sm ghost" aria-pressed={live} onClick={() => setLive((v) => !v)} title="نمای دقیق خود سایت با پیش‌نویس ذخیره‌شده">
            <MonitorPlay size={16} aria-hidden /> نمای دقیق
          </button>
          <ShortcutHelp title="میان‌برهای اسلایدساز" shortcuts={SLIDER_SHORTCUTS} />
          <button type="button" className="btn sm" aria-pressed={target.kind === "settings"} onClick={() => setTarget({ kind: "settings" })}>
            تنظیمات اسلایدر
          </button>
        </span>
      </div>
      {device !== "desktop" && (
        <p className="small ss-device-note">
          در حالت {DEVICE_LABEL[device]} هر تغییری فقط برای همین دستگاه ذخیره می‌شود{device === "mobile" ? " (موبایل از تبلت و دسکتاپ ارث می‌برد)" : " (تبلت از دسکتاپ ارث می‌برد)"}. فیلدهای تغییرکرده نقطهٔ رنگی دارند.
        </p>
      )}

      <div className="ss-grid">
        <aside className="ss-panel" aria-label="اسلایدها و لایه‌ها">
          <div className="ss-panel-head">
            <h3>اسلایدها</h3>
            {canEdit && (
              <button type="button" className="btn sm" onClick={addSlide}>
                <Plus size={14} aria-hidden /> اسلاید
              </button>
            )}
          </div>
          <ol className="ss-slides">
            {slides.map((s, i) => {
              const bg = s.background?.image?.src;
              return (
                <li key={s.key} aria-current={s === slide || undefined} data-off={s.enabled === false || undefined}>
                  <button type="button" className="ss-thumb" onClick={() => (setSlideKey(s.key), setTarget({ kind: "slide" }))} style={{ background: s.background?.color }}>
                    {bg && <img src={previewSrc(bg)} alt="" />}
                    <span>
                      {String(i + 1).padStart(2, "0")} · {s.name ?? (L(s.copy?.title, "fa").split("\n")[0] || s.key)}
                    </span>
                  </button>
                  {canEdit && (
                    <span className="ss-tools">
                      <button type="button" onClick={() => moveSlide(s, -1)} disabled={i === 0} aria-label="بالاتر">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" onClick={() => moveSlide(s, 1)} disabled={i === slides.length - 1} aria-label="پایین‌تر">
                        <ArrowDown size={13} />
                      </button>
                      <button type="button" onClick={() => setSlide({ ...s, enabled: s.enabled === false })} aria-label={s.enabled === false ? "نمایش" : "پنهان"}>
                        {s.enabled === false ? <EyeSlash size={13} /> : <Eye size={13} />}
                      </button>
                      <button type="button" onClick={() => duplicateSlide(s)} aria-label="کپی">
                        <CopyIcon size={13} />
                      </button>
                      {library && (
                        <button type="button" onClick={() => saveToLibrary(s)} aria-label="ذخیره در کتابخانه" title="ذخیره در کتابخانه">
                          <BookmarkSimple size={13} />
                        </button>
                      )}
                      <button type="button" onClick={() => removeSlide(s)} disabled={slides.length < 2} aria-label="حذف">
                        <Trash size={13} />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ol>

          <div className="ss-panel-head">
            <h3>لایه‌های این اسلاید</h3>
          </div>
          {canEdit && (
            <div className="ss-add">
              {(["text", "image", "button", "shape"] as const).map((k) => (
                <button key={k} type="button" className="btn sm" onClick={() => addLayer(k)}>
                  {KIND_ICON[k]} {KIND_LABEL[k]}
                </button>
              ))}
            </div>
          )}
          <ul className="ss-layers">
            {layersByZ.map((l) => {
              const hidden = !!read(l, device, "hidden");
              const selected = selectedKeys.includes(l.key);
              return (
                <li
                  key={l.key}
                  aria-current={selected || undefined}
                  draggable={canEdit && renaming !== l.key}
                  onDragStart={() => setDragRow(l.key)}
                  onDragOver={(e) => dragRow && e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!dragRow || dragRow === l.key) return setDragRow(null);
                    const order = layersByZ.map((x) => x.key).filter((k) => k !== dragRow);
                    order.splice(order.indexOf(l.key), 0, dragRow);
                    setSlide(restackByOrder(slide, order, device));
                    setDragRow(null);
                  }}
                  data-dragging={dragRow === l.key || undefined}
                >
                  {renaming === l.key ? (
                    <input
                      className="ss-rename"
                      autoFocus
                      defaultValue={l.name ?? ""}
                      placeholder={KIND_LABEL[l.kind]}
                      aria-label="نام لایه"
                      onBlur={(e) => (setLayer(l.key, (x) => ({ ...x, name: e.target.value.trim() || undefined })), setRenaming(null))}
                      onKeyDown={(e) => (e.key === "Enter" ? (e.currentTarget as HTMLInputElement).blur() : e.key === "Escape" && setRenaming(null))}
                    />
                  ) : (
                    <button
                      type="button"
                      className="ss-layer-name"
                      onClick={(e) => (e.shiftKey ? toggleLayer(l.key) : setTarget({ kind: "layer", key: l.key }))}
                      onDoubleClick={() => canEdit && setRenaming(l.key)}
                      title="دوبار کلیک: تغییر نام · Shift+کلیک: انتخاب چندتایی · کشیدن: ترتیب"
                      data-hidden={hidden || undefined}
                    >
                      {KIND_ICON[l.kind]} {l.name ?? (L(l.text, "fa").slice(0, 24) || KIND_LABEL[l.kind])}
                      {l.locked && <Lock size={12} aria-label="قفل" />}
                      <span className="ss-z">z {(read(l, device, "z") as number) ?? 50}</span>
                    </button>
                  )}
                  {canEdit && (
                    <span className="ss-tools">
                      <button type="button" onClick={() => restack(l, 1)} aria-label="جلوتر">
                        <ArrowUp size={13} />
                      </button>
                      <button type="button" onClick={() => restack(l, -1)} aria-label="عقب‌تر">
                        <ArrowDown size={13} />
                      </button>
                      <button type="button" onClick={() => setLocked([l.key], !l.locked)} aria-label={l.locked ? "باز کردن قفل" : "قفل"}>
                        {l.locked ? <Lock size={13} /> : <LockOpen size={13} />}
                      </button>
                      <button type="button" onClick={() => setLayer(l.key, (x) => write(x, device, { hidden: hidden ? undefined : true }))} aria-label={hidden ? "نمایش" : "پنهان"}>
                        {hidden ? <EyeSlash size={13} /> : <Eye size={13} />}
                      </button>
                      <button type="button" onClick={() => duplicateLayer(l)} aria-label="کپی">
                        <CopyIcon size={13} />
                      </button>
                      <button type="button" onClick={() => removeLayer(l)} aria-label="حذف">
                        <Trash size={13} />
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
            {builtin.map(([t, label, hidden]) => (
              <li key={t.kind} aria-current={isSel(t) || undefined} className="ss-builtin">
                <button type="button" className="ss-layer-name" onClick={() => setTarget(t)} data-hidden={hidden || undefined}>
                  {label}
                </button>
              </li>
            ))}
          </ul>
          <p className="small muted">بالاتر در فهرست = جلوتر؛ ردیف‌ها را بکشید تا ترتیب عوض شود. برای بردن متن زیر یک عکس، ترتیب عکس را از متن بیشتر کنید.</p>
        </aside>

        <div className="ss-center">
          <Stage
            slide={slide}
            prev={prevSlide}
            device={device}
            locale={locale}
            target={target}
            onSelect={setTarget}
            selected={selectedKeys}
            onToggle={toggleLayer}
            onMenu={(e, t) => {
              if (t.kind !== "layer") return;
              if (!selectedKeys.includes(t.key)) setTarget(t);
              setMenu({ x: e.clientX, y: e.clientY, key: t.key });
            }}
            zoom={zoom}
            showGuides={guides}
            onChange={setSlide}
            onStart={startGesture}
            fonts={fontMap}
            play={play}
            transition={transition}
            duration={settings.duration}
            canEdit={canEdit}
          />
          <p className="small muted">
            بوم تقریبی است و برای چیدن است: لایه‌ها را بکشید (به خط‌های راهنما می‌چسبند؛ Alt برای آزاد)، با دستگیرهٔ گوشه عرض و با دستگیرهٔ بالا چرخش را عوض کنید، Shift+کلیک برای چند لایه و کلیک راست برای منو. «نمای دقیق» خود سایت را با پیش‌نویس نشان می‌دهد؛ کلید ? همهٔ میان‌برها.
          </p>
          <SlideTimeline
            layers={slide.layers ?? []}
            seconds={slide.interval || settings.interval}
            selected={selectedKeys}
            onSelect={(key) => setTarget({ kind: "layer", key })}
            onChange={(key, animation, merge) => setSlide(updateLayer(slide, key, (l) => ({ ...l, animation })), merge)}
            onStart={startGesture}
            canEdit={canEdit}
            label={(l) => l.name ?? KIND_LABEL[l.kind]}
          />
          {live && <LivePreview device={device} locale={locale} version={savedAt?.getTime() ?? 0} />}
          {menu?.key && slide.layers?.some((l) => l.key === menu.key) && (
            <LayerMenu
              x={menu.x}
              y={menu.y}
              locked={!!slide.layers.find((l) => l.key === menu.key)?.locked}
              count={selectedKeys.includes(menu.key) ? selectedKeys.length : 1}
              canEdit={canEdit}
              onClose={() => setMenu(null)}
              onPick={(a) => (runMenu(a, menu.key!), setMenu(null))}
            />
          )}
        </div>

        <aside className="ss-panel ss-inspector" aria-label="تنظیمات">
          <div className="ss-panel-head">
            <h3>{title}</h3>
            {target.kind !== "settings" && target.kind !== "slide" && <span className="badge accent">{DEVICE_LABEL[device]}</span>}
          </div>
          <div className="ss-fields">{inspector}</div>
        </aside>
      </div>
      <SlideLibrary open={picking} onClose={() => setPicking(false)} onPick={addSlideFrom} library={library} canEdit={canEdit} />
    </div>
  );
}

/** Adds or removes `v` in an optional list (empty lists are dropped). */
function toggleIn<T extends string>(list: T[] | undefined, v: T, on: boolean): T[] | undefined {
  const next = on ? [...new Set([...(list ?? []), v])] : (list ?? []).filter((x) => x !== v);
  return next.length ? next : undefined;
}

/** Loads uploaded font files into the console so the stage shows them. */
function useUploadedFonts(fonts?: FontSettings) {
  useEffect(() => {
    if (typeof FontFace === "undefined") return;
    for (const f of fonts?.families ?? [])
      for (const file of f.files ?? []) {
        if (!file.src) continue;
        const face = new FontFace(`opex-${f.key}`, `url(${previewSrc(file.src)})`, { weight: String(file.weight ?? 400), style: file.style ?? "normal" });
        face.load().then((x) => document.fonts.add(x), () => {});
      }
  }, [fonts]);
}
