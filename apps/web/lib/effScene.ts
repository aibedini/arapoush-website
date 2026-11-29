import { effSceneContent, type EffSceneContent } from "@arapoush/schema";
import type { EffProduct } from "@/lib/products";
import { findPart, partRole } from "@/lib/parts";

export type { EffSceneContent, EffScenePart } from "@arapoush/schema";

/** The page's print, marks and exploded parts for the 3D scene (E2, E3). Call ensureContent() first. */
export function effScene(product: EffProduct, siteLogo?: string): EffSceneContent {
  return effSceneContent(
    product,
    (id) => {
      const m = findPart(id);
      return m ? { kind: partRole(m), src: m.src, axis: m.axis, anchorMm: m.anchorMm, ...(m.look ? { look: m.look } : {}) } : undefined;
    },
    siteLogo,
  );
}
