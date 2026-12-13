import { readLook } from "../look.ts";
import { isBlockKind, TUBE_SECTIONS, type BlockProps, type LayoutSection, type PageSectionDef } from "@arapoush/schema";

export type TubeSection = LayoutSection & { style?: string };

/**
 * The tube page's sections from content (T4). Unknown types and duplicate ids are dropped, an
 * unknown style falls back to the section's default, and the configurator is always kept: the
 * page is about it.
 */
export function normalizeTubeLayout(raw: unknown[]): TubeSection[] {
  return normalizeLayout(raw, TUBE_SECTIONS, { id: "configurator", type: "configurator", enabled: true, style: "viewerStart" }, 1);
}

/**
 * A page's sections from content (T4, E1), against that page's built-ins. `keep` is the section the
 * page cannot do without: put back at `at` when missing, and with `always` never hidden either.
 */
export function normalizeLayout(raw: unknown[], SECTIONS: Record<string, PageSectionDef>, keep: TubeSection, at: number, always = false): TubeSection[] {
  const seen = new Set<string>();
  const out = (raw as Record<string, unknown>[]).flatMap((s): TubeSection[] => {
    const type = String(s?.type ?? "");
    const builtIn = Object.hasOwn(SECTIONS, type);
    if (!builtIn && !isBlockKind(type)) return [];
    const id = String(s.id ?? type).replace(/[^\w-]/g, "");
    if (!id || seen.has(id)) return [];
    seen.add(id);
    const styles: readonly string[] = builtIn ? SECTIONS[type]!.styles : [];
    const style = styles.includes(String(s.style)) ? String(s.style) : styles[0];
    const props = s.props && typeof s.props === "object" && !Array.isArray(s.props) ? (s.props as BlockProps) : undefined;
    const look = readLook(s.look);
    return [{ id, type, enabled: s.enabled !== false || (always && type === keep.type), ...(style ? { style } : {}), ...(props ? { props } : {}), ...(look ? { look } : {}) }];
  });
  if (!out.some((s) => s.type === keep.type)) out.splice(Math.min(at, out.length), 0, keep);
  return out;
}
