import type { GroupField, ListField, NumberField } from "./fields.ts";

/**
 * Effervescent tube artwork and exploded parts (E2, E3), edited in OPEX under
 * `product.effervescent.page` → `/data/art` and `/data/assembly/parts`. The website's 3D scene and
 * the renderer read the same data, so a change shows on the live page and in the renders.
 */

/** Built-in parametric pieces (scaled from the tube's diameter), or a model from the 3D studio. */
export const EFF_PART_KINDS = ["cap", "cage", "cartridge", "ring", "model"] as const;
export type EffPartKind = (typeof EFF_PART_KINDS)[number];
export const EFF_VARIANTS = ["spiral", "plain"] as const;
export type EffVariant = (typeof EFF_VARIANTS)[number];

type L10n = Partial<Record<"fa" | "en" | "tr", string>>;
export type EffImg = { src: string; width?: number; height?: number };

/**
 * One piece of the exploded view, listed top to bottom. `gap`: the space under it when the view is
 * open, in percent of the tube's diameter. `variants`: the cap variants it belongs to (empty: all).
 * `part`: a `product.parts` id, for kind "model".
 */
export type EffPart = { id: string; kind: EffPartKind; enabled?: boolean; name?: L10n; color?: string; gap?: number; variants?: EffVariant[]; part?: string };

/** Empty fields keep the drawn defaults (wordmark, blue sleeve, the logo on the sleeve). */
export type EffArt = { word?: string; sleeve?: EffImg; tablet?: EffImg; crown?: EffImg; logo?: EffImg };

/**
 * The hero stage (E4, E6): the glass beside the tube, the tube itself and its tablets, sized and
 * placed by the editor. Percentages: `glassSize` scales the whole drawn glass, `glassHeight` and
 * `glassWidth` stretch it; `tubeScale` scales the tube on stage, `tubeHeight` and `tubeDiameter`
 * stretch it (for the show only: the sizes table and the size renders keep the real millimetres);
 * `tabletThickness` is percent of the tube's diameter, `tabletDiameter` percent of its bore.
 * Positions move the piece in the hero, in percent of the tube's height (x: towards the glass side,
 * y: up, z: towards the viewer). `tabletCount` 0 fills the tube. Colours are hex.
 */
export type EffStage = {
  glass?: boolean;
  glassSize?: number;
  glassHeight?: number;
  glassWidth?: number;
  glassX?: number;
  glassZ?: number;
  tubeScale?: number;
  tubeHeight?: number;
  tubeDiameter?: number;
  tubeX?: number;
  tubeY?: number;
  tabletThickness?: number;
  tabletDiameter?: number;
  tabletCount?: number;
  tabletColor?: string;
  speckleColor?: string;
};
export const EFF_DEFAULT_STAGE: Required<EffStage> = {
  glass: true,
  glassSize: 100,
  glassHeight: 100,
  glassWidth: 100,
  glassX: 0,
  glassZ: 0,
  tubeScale: 100,
  tubeHeight: 100,
  tubeDiameter: 100,
  tubeX: 0,
  tubeY: 0,
  tabletThickness: 20,
  tabletDiameter: 96,
  tabletCount: 0,
  tabletColor: "#f6f3ec",
  speckleColor: "#e8893a",
};

type StageNumber = Exclude<keyof EffStage, "glass" | "tabletColor" | "speckleColor">;
/** Range, step, unit and console label of every stage number (the editor draws sliders from it). */
export const EFF_STAGE_RANGES: Record<StageNumber, { min: number; max: number; step: number; unit: string; label: string; integer?: boolean }> = {
  glassSize: { min: 50, max: 160, step: 1, unit: "%", label: "Glass size (% of the drawn glass)" },
  glassHeight: { min: 60, max: 160, step: 1, unit: "%", label: "Glass height (%)" },
  glassWidth: { min: 60, max: 160, step: 1, unit: "%", label: "Glass diameter (%)" },
  glassX: { min: -60, max: 60, step: 1, unit: "%", label: "Glass position, sideways (% of the tube height)" },
  glassZ: { min: -40, max: 40, step: 1, unit: "%", label: "Glass position, front and back (% of the tube height)" },
  tubeScale: { min: 60, max: 150, step: 1, unit: "%", label: "Tube size on stage (%)" },
  tubeHeight: { min: 70, max: 140, step: 1, unit: "%", label: "Tube height on stage (% of the real height)" },
  tubeDiameter: { min: 70, max: 140, step: 1, unit: "%", label: "Tube diameter on stage (% of the real diameter)" },
  tubeX: { min: -40, max: 40, step: 1, unit: "%", label: "Tube position in the hero, sideways (% of its height)" },
  tubeY: { min: -40, max: 40, step: 1, unit: "%", label: "Tube position in the hero, up and down (% of its height)" },
  tabletThickness: { min: 8, max: 45, step: 1, unit: "%", label: "Tablet thickness (% of the tube diameter)" },
  tabletDiameter: { min: 50, max: 100, step: 1, unit: "%", label: "Tablet diameter (% of the tube's bore)" },
  tabletCount: { min: 0, max: 22, step: 1, unit: "", label: "Tablets in the tube (0: as many as fit)", integer: true },
};

/** Stage values checked and clamped, defaults where missing or invalid. */
export function effStage(raw: unknown): Required<EffStage> {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const hex = (v: unknown, d: string) => (typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v : d);
  const D = EFF_DEFAULT_STAGE;
  const nums = Object.fromEntries(
    Object.entries(EFF_STAGE_RANGES).map(([k, x]) => {
      const v = r[k];
      const n = typeof v === "number" && Number.isFinite(v) ? Math.min(x.max, Math.max(x.min, v)) : D[k as StageNumber];
      return [k, x.integer ? Math.round(n) : n];
    }),
  ) as Record<StageNumber, number>;
  return { glass: r.glass !== false, ...nums, tabletColor: hex(r.tabletColor, D.tabletColor), speckleColor: hex(r.speckleColor, D.speckleColor) };
}

/** Stage values that change the tube's or the tablets' geometry (the scene rebuilds for them). */
export const EFF_STAGE_GEOMETRY = ["tubeScale", "tubeHeight", "tubeDiameter", "tabletThickness", "tabletDiameter", "tabletCount", "tabletColor", "speckleColor"] as const;

/** The pieces as the site drew them before E3 (same positions, same colours). */
export const EFF_DEFAULT_PARTS: EffPart[] = [
  { id: "cap", kind: "cap", enabled: true, name: { fa: "درپوش", en: "Cap", tr: "Kapak" }, gap: 31 },
  { id: "cage", kind: "cage", enabled: true, name: { fa: "اسپیرال / قفسه", en: "Spiral / cage", tr: "Spiral / kafes" }, gap: 30 },
  { id: "cartridge", kind: "cartridge", enabled: true, name: { fa: "کارتریج سیلیکاژل", en: "Silica-gel cartridge", tr: "Silika jel kartuşu" }, gap: 16.5 },
  { id: "ring-grey", kind: "ring", enabled: true, name: { fa: "حلقهٔ خاکستری", en: "Grey ring", tr: "Gri halka" }, color: "#a9adb1", gap: 10.5 },
  { id: "ring-orange", kind: "ring", enabled: true, name: { fa: "حلقهٔ نارنجی", en: "Orange ring", tr: "Turuncu halka" }, color: "#e8641c", gap: 6 },
];

const HEX = /^#[0-9a-f]{6}$/i;

/** The enabled parts for a variant, with ids, colours and gaps checked (unknown kinds dropped). */
export function effParts(raw: unknown, variant: EffVariant): EffPart[] {
  const list = Array.isArray(raw) && raw.length ? (raw as Record<string, unknown>[]) : EFF_DEFAULT_PARTS;
  const seen = new Set<string>();
  return list.flatMap((p): EffPart[] => {
    const kind = String(p?.kind ?? "") as EffPartKind;
    if (!EFF_PART_KINDS.includes(kind) || p.enabled === false) return [];
    const id = String(p.id ?? kind).replace(/[^\w-]/g, "") || kind;
    if (seen.has(id)) return [];
    seen.add(id);
    const variants = Array.isArray(p.variants) ? (p.variants as string[]).filter((v): v is EffVariant => (EFF_VARIANTS as readonly string[]).includes(v)) : [];
    if (variants.length && !variants.includes(variant)) return [];
    if (kind === "model" && !p.part) return [];
    const gap = typeof p.gap === "number" && Number.isFinite(p.gap) ? Math.min(200, Math.max(0, p.gap)) : 15;
    const color = typeof p.color === "string" && HEX.test(p.color) ? p.color : undefined;
    return [{ id, kind, gap, ...(color ? { color } : {}), ...(variants.length ? { variants } : {}), ...(p.part ? { part: String(p.part) } : {}), ...(p.name ? { name: p.name as L10n } : {}) }];
  });
}

/** A 3D studio model as the scene mounts it (millimetres; `product.parts`). */
export type EffMount = { kind: "body" | "shoulder" | "closure" | "insert"; src: string; axis: "+Y" | "-Y" | "+X" | "-X" | "+Z" | "-Z"; anchorMm: [number, number, number]; look?: { finish: EffFinish; hex: string; meshes?: { i: number; finish: EffFinish; hex: string }[] } };
type EffFinish = "matte" | "gloss" | "metal" | "brushed" | "clear" | "glass";
/** One exploded piece as the 3D scene builds it; a "model" carries its studio mount. */
export type EffScenePart = { id: string; kind: EffPartKind; gap: number; color?: string; mount?: EffMount };
/**
 * What the effervescent scene draws from content: the print and marks (empty: the drawn design)
 * and the pieces per cap variant, top to bottom. The page passes it to the scene; the OPEX
 * renderer hands a draft's to `window.__effScene.setContent`.
 */
export type EffSceneContent = { word: string; logo?: string; sleeve?: string; tablet?: string; crown?: string; parts: Record<EffVariant, EffScenePart[]>; stage?: Required<EffStage>; capModel?: EffCapModel };

/**
 * The real cap (E5), made from Arapoush's own CAD file (cap27.STEP, one moulded piece: the cap with
 * its spiral cage). It replaces the drawn cap and cage for its variants, scaled from the diameter it
 * was drawn for. Locked: the file is converted by our team.
 */
export type EffCapModel = { src: string; diameter: number; variants: EffVariant[] };

/** The cap model checked: a site path, a sane diameter and known variants. */
export function effCapModel(raw: unknown): EffCapModel | undefined {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (typeof r.src !== "string" || !/^\/(models|media)\/[\w\-./]+\.glb$/.test(r.src) || r.src.includes("..")) return undefined;
  const diameter = typeof r.diameter === "number" && r.diameter >= 10 && r.diameter <= 80 ? r.diameter : 27;
  const variants = Array.isArray(r.variants) ? (r.variants as string[]).filter((v): v is EffVariant => (EFF_VARIANTS as readonly string[]).includes(v)) : [];
  return { src: r.src, diameter, variants: variants.length ? variants : [...EFF_VARIANTS] };
}

/** Resolves `/data` art and parts into scene content; `part` looks up a studio model by id. */
export function effSceneContent(data: { art?: EffArt; assembly?: { parts?: unknown }; stage?: unknown; capModel?: unknown } | undefined, part: (id: string) => EffMount | undefined, siteLogo?: string): EffSceneContent {
  const art = data?.art ?? {};
  const parts = Object.fromEntries(
    EFF_VARIANTS.map((v) => [
      v,
      effParts(data?.assembly?.parts, v).flatMap((p): EffScenePart[] => {
        const base = { id: p.id, kind: p.kind, gap: p.gap ?? 15, ...(p.color ? { color: p.color } : {}) };
        if (p.kind !== "model") return [base];
        // A model that is not (or no longer) approved in the studio is left out.
        const mount = part(p.part!);
        return mount ? [{ ...base, mount }] : [];
      }),
    ]),
  ) as Record<EffVariant, EffScenePart[]>;
  const src = (i: EffImg | undefined) => (typeof i?.src === "string" && i.src ? i.src : undefined);
  const logo = src(art.logo) ?? siteLogo;
  const out: EffSceneContent = { word: (typeof art.word === "string" && art.word.trim()) || "ARAPOUSH", parts, stage: effStage(data?.stage) };
  if (logo) out.logo = logo;
  const capModel = effCapModel(data?.capModel);
  if (capModel) out.capModel = capModel;
  for (const k of ["sleeve", "tablet", "crown"] as const) {
    const v = src(art[k]);
    if (v) out[k] = v;
  }
  return out;
}

const text = (label: string, max = 120) => ({ kind: "text" as const, localized: false, max, label });

/** Console fields for `/data/art` and `/data/assembly` (the seed leaves art empty). */
export function effFields(): { art: GroupField; assembly: GroupField; stage: GroupField } {
  const parts: ListField = {
    kind: "list",
    key: "id",
    max: 16,
    label: "Exploded parts (top to bottom)",
    of: {
      kind: "group",
      fields: {
        id: text("Part id", 40),
        kind: { kind: "enum", values: [...EFF_PART_KINDS], label: "Piece (cap, cage, cartridge, ring, or a 3D studio model)" },
        enabled: { kind: "boolean", label: "Shown" },
        name: { kind: "text", localized: true, max: 80, label: "Name" },
        color: text("Colour (hex, empty: white plastic)", 7),
        gap: { kind: "number", min: 0, max: 200, label: "Space under it when open (% of diameter)" },
        variants: { kind: "list", label: "Only with these caps (empty: all)", of: { kind: "enum", values: [...EFF_VARIANTS] } },
        part: text("3D studio part id (for a model)", 40),
      },
    },
  };
  return {
    art: {
      kind: "group",
      label: "Print and marks (empty: the drawn design)",
      fields: {
        word: text("Wordmark on tablets, cap and sleeve", 24),
        sleeve: { kind: "image", label: "Sleeve artwork: the whole print laid flat (width = around the tube, height = along it)" },
        tablet: { kind: "image", label: "Mark pressed into the tablets (PNG/SVG on a transparent background)" },
        crown: { kind: "image", label: "Mark on top of the cap (PNG/SVG on a transparent background)" },
        logo: { kind: "image", label: "Small logo on the drawn sleeve" },
      },
    },
    assembly: { kind: "group", label: "Exploded view", fields: { parts } },
    stage: {
      kind: "group",
      label: "Hero: glass, tube and tablets",
      fields: {
        glass: { kind: "boolean", label: "Show the glass of water" },
        ...Object.fromEntries(Object.entries(EFF_STAGE_RANGES).map(([k, x]) => [k, { kind: "number", min: x.min, max: x.max, step: x.step, unit: x.unit, slider: true, ...(x.integer ? { integer: true } : {}), label: x.label } satisfies NumberField])),
        tabletColor: text("Tablet colour (hex)", 7),
        speckleColor: text("Tablet speckle colour (hex)", 7),
      },
    },
  };
}
