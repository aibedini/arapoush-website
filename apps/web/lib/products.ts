import tube from "@/content/products/multi-layer-tube.json";
import effervescent from "@/content/products/effervescent-tube.json";
import type { Assembly3d, Part3d, TubeProduct } from "@/lib/configurator/model";
import { getParts } from "@/lib/parts";
import { entry } from "@/lib/content";

/**
 * Product content, edited in OPEX (product.tube.catalogue + the page images in product.tube.page).
 * Without OPEX it is content/products/*.json, as before. Call ensureContent() earlier in the request.
 */
export function getTubeProduct(): TubeProduct {
  const catalogue = entry<Record<string, unknown>>("product.tube.catalogue");
  const base = (catalogue ? { ...tube, ...catalogue, images: entry<{ images?: unknown }>("product.tube.page")?.images ?? tube.images } : tube) as unknown as TubeProduct;
  return { ...base, studio: studioAssemblies(base) };
}

/**
 * The 3D studio assemblies the catalogue's links use, resolved from the published parts library
 * (`product.parts`): only those, so the page carries no unused models. An assembly or part that is not
 * published is left out, and the configurator falls back to the closure's own 3D.
 */
function studioAssemblies(t: TubeProduct): Record<string, Assembly3d> {
  const wanted = new Set((t.links3d ?? []).map((l) => l.assembly));
  if (!wanted.size) return {};
  const lib = getParts();
  const part = (id?: string): Part3d | undefined => {
    const p = id ? lib.parts.find((x) => x.id === id) : undefined;
    return p ? { src: p.src, axis: p.axis, anchorMm: p.anchorMm, neckDiameterMm: p.neckDiameterMm, sizeMm: p.sizeMm, ...(p.neck ? { neck: p.neck } : {}), ...(p.look ? { look: p.look as Part3d["look"] } : {}) } : undefined;
  };
  const out: Record<string, Assembly3d> = {};
  for (const a of lib.assemblies) {
    if (!wanted.has(a.id)) continue;
    const closure = part(a.closure);
    const body = part(a.body);
    const shoulder = body ? part(a.shoulder) : undefined;
    if (closure || body) out[a.id] = { ...(closure ? { closure } : {}), ...(body ? { body } : {}), ...(shoulder ? { shoulder } : {}) };
  }
  return out;
}


export type Img = { src: string; width: number; height: number };
type L = Record<string, string>;
export type EffSizeDef = { id: string; d: number; h: number; render: Img & { base: number; mouth: number; left: number; right: number } };
export type EffProduct = {
  defaultSize: string;
  renderPxPerMm: number;
  dailyCapacity: number;
  since: L;
  sizes: EffSizeDef[];
  /**
   * `image`: transparent 3D render (also used for SEO). `photo`: the section's photograph. `parts`:
   * where each part sits in the photo, as fractions: y = its centre from the top, x = its outer edge
   * inset from the side the callouts are on.
   */
  caps: {
    variants: { id: "spiral" | "plain"; name: L; image: Img; photo: Img; parts: { id: CapPart; y: number; x: number }[] }[];
    background: Img;
  };
  /** `studio`: optional photographic backdrop behind the hero's live 3D. */
  /** `posters`: the hero renders per shape and direction (made by the OPEX renderer, P10). */
  images: { poster: Img; posters?: Partial<Record<"wide-ltr" | "tall-ltr" | "wide-rtl" | "tall-rtl", Img>>; uses: Img; usesPhoto: Img; usesBg: Img; studio?: Img };
  /** Print artwork and marks (E2); empty fields keep the drawn design. */
  art?: import("@arapoush/schema").EffArt;
  /** The exploded view's pieces, top to bottom (E3); see `effParts`. */
  assembly?: { parts?: unknown[] };
};

export type CapPart = "cap" | "structure" | "chamber" | "mouth";

const IMAGE_FILE = /\.(webp|png|jpe?g|gif|svg|avif)$/i;

/** Effervescent tube content (sizes, caps, figures, photos); same admin/backend contract as getTubeProduct. */
export function getEffervescentProduct(): EffProduct {
  const p = (entry<{ data?: EffProduct }>("product.effervescent.page")?.data ?? effervescent) as unknown as EffProduct;
  return withImages(p, effervescent as unknown as EffProduct);
}

/**
 * A render or photo that is not an image file (a 3D model picked by mistake) would leave an empty
 * frame: the file's own image stands in, matched by size or cap id.
 */
export function withImages(p: EffProduct, file: EffProduct): EffProduct {
  // An image needs an image file; a size render also its pixel size (the lineup scales by it).
  const ok = (i: { src?: string } | undefined) => !!i?.src && IMAGE_FILE.test(i.src);
  const okRender = (r: EffSizeDef["render"] | undefined) => ok(r) && r!.width > 0 && r!.height > 0;
  if (p.sizes.every((s) => okRender(s.render)) && p.caps.variants.every((v) => ok(v.image) && ok(v.photo))) return p;
  return {
    ...p,
    // Matched by id, or by position when the id was renamed.
    sizes: p.sizes.map((s, i) => (okRender(s.render) ? s : { ...s, render: (file.sizes.find((f) => f.id === s.id) ?? file.sizes[i])?.render ?? s.render })),
    caps: {
      ...p.caps,
      variants: p.caps.variants.map((v) => {
        const f = file.caps.variants.find((x) => x.id === v.id);
        return { ...v, image: ok(v.image) ? v.image : (f?.image ?? v.image), photo: ok(v.photo) ? v.photo : (f?.photo ?? v.photo) };
      }),
    },
  };
}
