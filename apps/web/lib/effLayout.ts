import fallback from "@/content/products/effervescent-layout.json";
import { EFF_SECTIONS } from "@arapoush/schema";
import { entry } from "@/lib/content";
import { normalizeLayout, type TubeSection } from "@/lib/configurator/layout";

/**
 * The effervescent page's sections (E1): OPEX `product.effervescent.page` → layout, or
 * content/products/effervescent-layout.json. The 3D stage always stays and is never hidden: the
 * page opens with it and the OPEX renderer drives its scene. Call ensureContent() first.
 */
export const getEffLayout = (): TubeSection[] =>
  normalizeLayout((entry<{ layout?: { sections?: unknown[] } }>("product.effervescent.page")?.layout ?? fallback).sections ?? [], EFF_SECTIONS, { id: "stage", type: "stage", enabled: true }, 0, true);
