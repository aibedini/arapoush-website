import type { GroupField, ListField } from "./fields.ts";
import { BLOCK_KINDS, BLOCK_PROPS, SECTION_LOOK, type BlockKind, type BlockProps, type SectionLook } from "./blocks.ts";
import { SLIDER_FIELD, newSlide, newLayer, type Slide } from "./slider.ts";

/**
 * The editors' shared library (phase 4): slides saved as templates, page-builder blocks saved to
 * reuse on any page, and section looks saved as style presets. Console only: the site never reads
 * it. Built-in templates and presets below come with the console and cannot be deleted.
 */
export const LIBRARY_KEY = "console.library";

export type SavedSlide = { id: string; name: string; slide: Slide };
export type SavedSection = { id: string; name: string; section: { type: BlockKind; props?: BlockProps; look?: SectionLook } };
export type StylePreset = { id: string; name: string; look: SectionLook };
export type Library = { slides?: SavedSlide[]; sections?: SavedSection[]; styles?: StylePreset[] };

const name = { kind: "text" as const, localized: false, max: 80, label: "Name", required: true };
const id = { kind: "text" as const, localized: false, max: 60, label: "Id", required: true };
const slideField = (SLIDER_FIELD.fields.slides as ListField).of;

export const LIBRARY_FIELD: GroupField = {
  kind: "group",
  label: "Editor library",
  fields: {
    slides: { kind: "list", key: "id", max: 60, label: "Slide templates", of: { kind: "group", label: "Template", fields: { id, name, slide: slideField } } },
    sections: {
      kind: "list",
      key: "id",
      max: 100,
      label: "Saved sections",
      of: {
        kind: "group",
        label: "Saved section",
        fields: { id, name, section: { kind: "group", label: "Section", fields: { type: { kind: "enum", values: [...BLOCK_KINDS], label: "Block" }, props: BLOCK_PROPS, look: SECTION_LOOK } } },
      },
    },
    styles: { kind: "list", key: "id", max: 60, label: "Style presets", of: { kind: "group", label: "Preset", fields: { id, name, look: SECTION_LOOK } } },
  },
};

const text = (fa: string, en: string) => ({ fa, en });

/** Starting points for a new slide, besides the blank one. Layer keys are made unique when added. */
export const SLIDE_TEMPLATES: { id: string; name: string; make: (key: string) => Slide }[] = [
  {
    id: "blank",
    name: "ساده (عنوان و متن)",
    make: (key) => newSlide(key),
  },
  {
    id: "dark-cta",
    name: "تیره با دکمه",
    make: (key) => ({
      ...newSlide(key),
      name: "تیره با دکمه",
      tone: "dark",
      background: { color: "#0e2b46" },
      copy: { title: text("عنوان روی زمینهٔ تیره", "A title on a dark background"), lead: text("یک جملهٔ کوتاه که پیشنهاد را روشن می‌کند.", "One short line that makes the offer clear."), color: "#ffffff", mutedColor: "#b7c1ca", leadColor: "#e5ebf0" },
    }),
  },
  {
    id: "centered",
    name: "وسط‌چین روی رنگ",
    make: (key) => ({
      ...newSlide(key),
      name: "وسط‌چین",
      background: { color: "#f3f0ed" },
      copy: { title: text("پیام اصلی\nدر وسط صفحه", "Main message\nin the centre"), lead: text("برای معرفی یک خبر یا محصول تازه.", "For news or a new product."), align: "center" },
      product: { hidden: true },
    }),
  },
  {
    id: "headline-layers",
    name: "تیتر بزرگ با لایه‌ها",
    make: (key) => ({
      ...newSlide(key),
      name: "تیتر و لایه‌ها",
      copy: { hidden: true },
      product: { hidden: true },
      background: { color: "#e7e9ee" },
      layers: [
        { ...newLayer("shape", "shape-1"), x: 72, y: 50, width: 34, background: "#92b6dd66", radius: 400, z: 10 },
        { ...newLayer("text", "text-1"), x: 30, y: 40, text: text("تیتر بزرگ", "Big headline"), tag: "h2", fontSize: 72, width: 46, z: 50 },
        { ...newLayer("text", "text-2"), x: 30, y: 58, text: text("یک خط توضیح زیر تیتر.", "A line of detail under the headline."), fontSize: 22, fontWeight: 400, width: 40, z: 50, animation: { type: "up", delay: 0.4, duration: 0.8 } },
        { ...newLayer("button", "button-1"), x: 22, y: 72, z: 60, animation: { type: "up", delay: 0.6, duration: 0.8 } },
      ],
    }),
  },
];

/** Built-in style presets for a section's look. */
export const LOOK_PRESETS: StylePreset[] = [
  { id: "navy", name: "سرمه‌ای با متن روشن", look: { background: "navy", ink: "light", spaceBefore: "l", spaceAfter: "l" } },
  { id: "cream", name: "کرم با فاصلهٔ زیاد", look: { background: "cream", spaceBefore: "xl", spaceAfter: "xl", mobile: { spaceBefore: "m", spaceAfter: "m" } } },
  { id: "boxed", name: "داخل کادر", look: { width: "contained", spaceBefore: "m", spaceAfter: "m" } },
  { id: "tight", name: "فشرده", look: { spaceBefore: "none", spaceAfter: "s" } },
];

/** A library entry's data, with every list present. */
export const libraryOf = (data: unknown): Required<Library> => {
  const d = (data && typeof data === "object" ? data : {}) as Library;
  return { slides: d.slides ?? [], sections: d.sections ?? [], styles: d.styles ?? [] };
};

/**
 * Editor notes (phase 7): comments on a page or one of its sections, and requests to publish from
 * people who may edit but not publish. Console only, like the library.
 */
export const NOTES_KEY = "console.notes";
export type EditorNote = {
  id: string;
  /** The visual editor's page key (home, tube, about…) or "slider". */
  page: string;
  section?: string;
  kind: "comment" | "publish";
  text: string;
  author: string;
  at: string;
  resolved?: boolean;
  /** publish: the entries with changes to publish. */
  entries?: string[];
};
export const NOTES_FIELD: GroupField = {
  kind: "group",
  label: "Editor notes",
  fields: {
    notes: {
      kind: "list",
      key: "id",
      max: 500,
      label: "Notes",
      of: {
        kind: "group",
        label: "Note",
        fields: {
          id,
          page: { kind: "text", localized: false, max: 40, label: "Page", required: true },
          section: { kind: "text", localized: false, max: 60, label: "Section" },
          kind: { kind: "enum", values: ["comment", "publish"], label: "Kind", required: true },
          text: { kind: "text", localized: false, multiline: true, max: 2000, label: "Text" },
          author: { kind: "text", localized: false, max: 120, label: "Author" },
          at: { kind: "text", localized: false, max: 40, label: "Time" },
          resolved: { kind: "boolean", label: "Resolved" },
          entries: { kind: "list", label: "Entries", max: 30, of: { kind: "text", localized: false, max: 80, label: "Entry" } },
        },
      },
    },
  },
};
export const notesOf = (data: unknown): EditorNote[] => ((data && typeof data === "object" ? (data as { notes?: EditorNote[] }).notes : undefined) ?? []);
